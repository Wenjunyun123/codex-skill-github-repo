#!/usr/bin/env python3
"""Read-only v2rayN inventory helper.

Outputs a redacted JSON summary of v2rayN config, local inbounds, routing
tables, subscriptions, profile counts, and likely node candidates. It never
prints passwords, UUIDs, subscription URLs, or full server addresses unless
--show-hosts is explicitly passed.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import sqlite3
import subprocess
from pathlib import Path


SENSITIVE_COLUMNS = {
    "Password",
    "Id",
    "Subid",
    "Address",
    "Username",
    "PublicKey",
    "ShortId",
    "EchConfigList",
}


def candidate_config_dirs() -> list[Path]:
    home = Path.home()
    candidates: list[Path] = []
    system = platform.system()
    if system == "Darwin":
        candidates.append(home / "Library/Application Support/v2rayN/guiConfigs")
    elif system == "Windows":
        appdata = os.environ.get("APPDATA")
        localappdata = os.environ.get("LOCALAPPDATA")
        if appdata:
            candidates.append(Path(appdata) / "v2rayN/guiConfigs")
        if localappdata:
            candidates.append(Path(localappdata) / "v2rayN/guiConfigs")
    candidates.extend(
        [
            home / "v2rayN/guiConfigs",
            Path.cwd() / "guiConfigs",
        ]
    )
    return candidates


def find_config_dir(explicit: str | None) -> Path:
    if explicit:
        path = Path(explicit).expanduser()
        if not path.exists():
            raise SystemExit(f"config dir does not exist: {path}")
        return path
    for path in candidate_config_dirs():
        if (path / "guiNConfig.json").exists() or (path / "guiNDB.db").exists():
            return path
    raise SystemExit("could not find v2rayN guiConfigs; pass --config-dir")


def read_json(path: Path) -> dict:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def redact(value, show_hosts: bool = False):
    if value is None:
        return None
    if show_hosts:
        return value
    text = str(value)
    if not text:
        return ""
    return {"len": len(text), "preview": text[:2] + "***" if len(text) > 2 else "***"}


def detect_profile_type(row: sqlite3.Row) -> str:
    config_type = row["ConfigType"]
    proto_extra = row["ProtoExtra"] or "{}"
    if config_type == 3 and "SsMethod" in proto_extra:
        return "shadowsocks"
    if config_type == 3:
        return "socks_or_shadowsocks"
    if config_type == 4:
        return "http"
    return f"config_type_{config_type}"


def fetch_rows(conn: sqlite3.Connection, sql: str, params=()) -> list[sqlite3.Row]:
    try:
        return conn.execute(sql, params).fetchall()
    except sqlite3.Error:
        return []


def summarize_db(db_path: Path, show_hosts: bool) -> dict:
    if not db_path.exists():
        return {"exists": False}
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    summary: dict = {"exists": True, "path": str(db_path)}

    tables = [
        row[0]
        for row in fetch_rows(
            conn,
            "select name from sqlite_master where type='table' order by name",
        )
    ]
    summary["tables"] = tables

    counts = {}
    for table in ("ProfileItem", "ProfileExItem", "SubItem", "RoutingItem", "FullConfigTemplateItem"):
        if table in tables:
            try:
                counts[table] = conn.execute(f"select count(*) from {table}").fetchone()[0]
            except sqlite3.Error:
                counts[table] = None
    summary["counts"] = counts

    subs = fetch_rows(
        conn,
        """
        select s.Id, s.Remarks, count(p.IndexId) as profile_count
        from SubItem s
        left join ProfileItem p on p.Subid=s.Id
        group by s.Id, s.Remarks
        order by s.Remarks
        """,
    )
    summary["subscriptions"] = [
        {
            "id_redacted": redact(row["Id"]),
            "remarks": row["Remarks"],
            "profile_count": row["profile_count"],
        }
        for row in subs
    ]

    routings = fetch_rows(
        conn,
        """
        select Id, Remarks, Enabled, IsActive, RuleNum,
               length(RuleSet) as rule_len,
               length(CustomRulesetPath4Singbox) as srs_len
        from RoutingItem
        order by Sort
        """,
    )
    summary["routings"] = [
        {
            **dict(row),
            "Id": redact(row["Id"]),
        }
        for row in routings
    ]

    full_templates = fetch_rows(
        conn,
        """
        select Id, Remarks, Enabled, CoreType,
               length(Config) as config_len,
               length(TunConfig) as tun_config_len,
               AddProxyOnly, ProxyDetour
        from FullConfigTemplateItem
        """,
    )
    summary["full_config_templates"] = [
        {
            **dict(row),
            "Id": redact(row["Id"]),
        }
        for row in full_templates
    ]

    profile_rows = fetch_rows(
        conn,
        """
        select p.IndexId, p.Remarks, p.ConfigType, p.CoreType, p.Subid,
               p.Address, p.Port, p.Username, p.Password, p.ProtoExtra,
               coalesce(e.Delay, -999) as Delay,
               coalesce(e.Speed, 0) as Speed,
               coalesce(e.Message, '') as Message
        from ProfileItem p
        left join ProfileExItem e on e.IndexId=p.IndexId
        order by p.Remarks
        """,
    )
    candidates = []
    keywords = {
        "high_risk": ["ATT", "住宅", "residential", "static"],
        "us": ["美国", "USA", "US", "OpenAI"],
        "hk": ["香港", "HK"],
        "sg": ["新加坡", "SG", "Singapore"],
    }
    for row in profile_rows:
        remarks = row["Remarks"] or ""
        groups = [
            group
            for group, terms in keywords.items()
            if any(term.lower() in remarks.lower() for term in terms)
        ]
        if not groups:
            continue
        candidates.append(
            {
                "index_id_redacted": redact(row["IndexId"]),
                "remarks": remarks,
                "candidate_groups": groups,
                "detected_type": detect_profile_type(row),
                "port": row["Port"] if show_hosts else "redacted",
                "address": row["Address"] if show_hosts else redact(row["Address"]),
                "has_username": bool(row["Username"]),
                "has_password": bool(row["Password"]),
                "delay": row["Delay"],
                "speed": row["Speed"],
                "message": row["Message"],
            }
        )
    summary["node_candidates"] = candidates[:120]
    conn.close()
    return summary


def summarize_config(config: dict) -> dict:
    return {
        "selected_index_id_redacted": redact(config.get("IndexId")),
        "selected_sub_index_id_redacted": redact(config.get("SubIndexId")),
        "inbounds": config.get("Inbound", []),
        "system_proxy": config.get("SystemProxyItem", {}),
        "tun": config.get("TunModeItem", {}),
        "routing_basic": config.get("RoutingBasicItem", {}),
    }


def run_command(args: list[str], timeout: int = 5) -> dict:
    try:
        completed = subprocess.run(
            args,
            text=True,
            capture_output=True,
            timeout=timeout,
            check=False,
        )
    except Exception as exc:
        return {
            "ok": False,
            "args": args,
            "error": f"{type(exc).__name__}: {exc}",
        }
    return {
        "ok": completed.returncode == 0,
        "args": args,
        "returncode": completed.returncode,
        "stdout": completed.stdout.strip()[:6000],
        "stderr": completed.stderr.strip()[:2000],
    }


def proxy_env_snapshot() -> dict:
    keys = [
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "ALL_PROXY",
        "NO_PROXY",
        "http_proxy",
        "https_proxy",
        "all_proxy",
        "no_proxy",
    ]
    return {key: os.environ.get(key) for key in keys if os.environ.get(key)}


def summarize_runtime() -> dict:
    system = platform.system()
    runtime = {
        "process_env_proxy": proxy_env_snapshot(),
        "commands": {},
    }
    if system == "Darwin":
        runtime["commands"]["listeners"] = run_command(["lsof", "-nP", "-iTCP", "-sTCP:LISTEN"])
        runtime["commands"]["system_proxy"] = run_command(["scutil", "--proxy"])
        runtime["commands"]["interactive_zsh_proxy"] = run_command(
            [
                "zsh",
                "-lic",
                "env | sort | grep -Ei '^(all_proxy|http_proxy|https_proxy|no_proxy|ALL_PROXY|HTTP_PROXY|HTTPS_PROXY|NO_PROXY)='",
            ]
        )
        runtime["commands"]["launchctl_http_proxy"] = run_command(["launchctl", "getenv", "HTTP_PROXY"])
        runtime["commands"]["launchctl_https_proxy"] = run_command(["launchctl", "getenv", "HTTPS_PROXY"])
        runtime["commands"]["launchctl_all_proxy"] = run_command(["launchctl", "getenv", "ALL_PROXY"])
    elif system == "Windows":
        runtime["commands"]["listeners"] = run_command(["netstat", "-ano"])
        runtime["commands"]["winhttp_proxy"] = run_command(["netsh", "winhttp", "show", "proxy"])
        runtime["commands"]["powershell_proxy_env"] = run_command(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                "Get-ChildItem Env:*proxy* | Select-Object Name,Value | ConvertTo-Json",
            ]
        )
    else:
        runtime["commands"]["listeners"] = run_command(["ss", "-ltnp"])
        runtime["commands"]["proxy_env"] = run_command(["env"])
    return runtime


def policy_guidance() -> dict:
    return {
        "required_buckets": {
            "direct": "LAN/private/CN traffic",
            "residential": "Claude, TikTok, PayPal, Meta, Netflix and account-risk surfaces",
            "ordinary_ai": "OpenAI, Codex, Gemini AI, Tabbit and ordinary AI/SaaS; prefer verified US nodes",
            "ordinary_video": "YouTube and media; prefer verified HK/JP/TW when available",
            "ordinary_exchange": "OKX, Binance, Gemini Exchange; usually SG or account jurisdiction",
            "ordinary_global": "GitHub, Telegram, registries, docs and unknown non-China traffic",
        },
        "red_flags": [
            "AI/SaaS, GitHub/Telegram, exchange traffic, and final fallback all point to the same SG group without evidence",
            "residential/static IP is used as the default overseas proxy",
            "direct/CN decision is based only on domain suffix and ignores geoip/geosite/private ranges",
            "deployment proceeds without terminal env, GUI/session env, system proxy, listener, and live URL probes",
            "deployment proceeds without timestamped backups of every changed file/database/service config",
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config-dir")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--show-hosts", action="store_true")
    args = parser.parse_args()

    config_dir = find_config_dir(args.config_dir)
    result = {
        "platform": platform.platform(),
        "config_dir": str(config_dir),
        "config": summarize_config(read_json(config_dir / "guiNConfig.json")),
        "database": summarize_db(config_dir / "guiNDB.db", args.show_hosts),
        "runtime": summarize_runtime(),
        "policy_guidance": policy_guidance(),
    }

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"platform: {result['platform']}")
        print(f"config_dir: {result['config_dir']}")
        print("inbounds:")
        for inbound in result["config"]["inbounds"]:
            print(f"  - {inbound.get('Protocol')} {inbound.get('LocalPort')}")
        print("candidate nodes:")
        for node in result["database"].get("node_candidates", []):
            print(
                f"  - {node['remarks']} [{','.join(node['candidate_groups'])}] "
                f"{node['detected_type']} delay={node['delay']} speed={node['speed']}"
            )
        print("runtime proxy env:")
        for key, value in result["runtime"]["process_env_proxy"].items():
            print(f"  {key}={value}")


if __name__ == "__main__":
    main()
