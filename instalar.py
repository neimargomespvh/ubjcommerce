#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Instalador Full - Comercio ERP v1.6.2
Execute na RAIZ do projeto:  py instalar.py
"""
from __future__ import annotations

import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path

VERSION = "1.6.2"
APP = "Comercio ERP"
PORT = 3000
ROOT = Path(__file__).resolve().parent

if platform.system() == "Windows":
    try:
        import ctypes
        ctypes.windll.kernel32.SetConsoleMode(ctypes.windll.kernel32.GetStdHandle(-11), 7)
    except Exception:
        pass

C, G, Y, R, M, X, B = "\033[1;36m", "\033[1;32m", "\033[1;33m", "\033[1;31m", "\033[1;35m", "\033[0m", "\033[1m"


def run(cmd, check=True, cwd=None):
    print(f"{C}> {cmd}{X}")
    r = subprocess.run(cmd, shell=True, cwd=cwd or ROOT)
    if check and r.returncode != 0:
        print(f"{R}Falha (codigo {r.returncode}){X}")
        sys.exit(r.returncode)
    return r.returncode


def write_crlf(path: Path, lines: list[str]):
    path.write_bytes(("\r\n".join(lines) + "\r\n").encode("ascii", errors="replace"))


def main():
    os.system("cls" if platform.system() == "Windows" else "clear")
    print(f"{C}{B}\n  COMERCIO ERP  v{VERSION}  -  Instalador Full\n  Pasta: {ROOT}\n{X}")

    print(f"{M}{B}==== 1/5 : Pasta do projeto ===={X}")
    if not (ROOT / "package.json").exists() or not (ROOT / "src").exists():
        print(f"{R}package.json ou src/ nao encontrados. Rode na raiz do ZIP descompactado.{X}")
        sys.exit(1)
    print(f"{G}OK Projeto detectado{X}")

    print(f"\n{M}{B}==== 2/5 : Node.js (>= 18) ===={X}")
    node = shutil.which("node")
    ok = False
    if node:
        try:
            ver = subprocess.check_output(["node", "-v"], text=True).strip()
            major = int(ver.lstrip("v").split(".")[0])
            if major >= 18:
                npm_v = subprocess.check_output(["npm", "-v"], text=True).strip()
                print(f"{G}OK Node.js {ver} / npm {npm_v}{X}")
                ok = True
            else:
                print(f"{Y}Node.js {ver} e antigo (precisa >= 18){X}")
        except Exception:
            pass
    if not ok:
        print(f"{Y}Node.js 18+ nao encontrado.{X}")
        if platform.system() == "Windows":
            print("  1) Instale em https://nodejs.org (LTS)")
            print("  2) Feche e abra o terminal de novo")
            print("  3) Rode: py instalar.py")
            try:
                import webbrowser
                webbrowser.open("https://nodejs.org/")
            except Exception:
                pass
        else:
            print("  nvm install 20  ou  https://nodejs.org/")
        sys.exit(1)

    print(f"\n{M}{B}==== 3/5 : npm install ===={X}")
    os.chdir(ROOT)
    run("npm install --no-fund --no-audit")
    print(f"{G}OK Dependencias instaladas{X}")

    print(f"\n{M}{B}==== 4/5 : .env.local ===={X}")
    env_local = ROOT / ".env.local"
    example = ROOT / ".env.example"
    if not env_local.exists():
        if example.exists():
            shutil.copy(example, env_local)
        else:
            env_local.write_text("VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\n", encoding="utf-8")
        print(f"{G}OK .env.local criado{X}")
        print(f"{Y}Supabase e opcional (modo demo offline sem URL/chave).{X}")
        url = input("  VITE_SUPABASE_URL [Enter=pular]: ").strip()
        key = input("  VITE_SUPABASE_ANON_KEY [Enter=pular]: ").strip()
        if url or key:
            text = env_local.read_text(encoding="utf-8")
            lines = []
            for line in text.splitlines():
                if url and line.startswith("VITE_SUPABASE_URL="):
                    lines.append(f"VITE_SUPABASE_URL={url}")
                elif key and line.startswith("VITE_SUPABASE_ANON_KEY="):
                    lines.append(f"VITE_SUPABASE_ANON_KEY={key}")
                else:
                    lines.append(line)
            env_local.write_text("\n".join(lines) + "\n", encoding="utf-8")
            print(f"{G}OK Credenciais gravadas{X}")
        else:
            print(f"{C}Modo demo offline{X}")
    else:
        print(f"{G}OK .env.local ja existe{X}")

    print(f"\n{M}{B}==== 5/5 : Scripts de inicio ===={X}")
    if platform.system() == "Windows":
        write_crlf(ROOT / "Iniciar-ERP.bat", [
            "@echo off",
            "chcp 65001 >nul",
            f"title {APP} v{VERSION}",
            'cd /d "%~dp0"',
            f"echo Iniciando http://localhost:{PORT} ...",
            "call npm run dev",
            "if errorlevel 1 pause",
        ])
        write_crlf(ROOT / "Build-Producao.bat", [
            "@echo off",
            "chcp 65001 >nul",
            "title Build Producao",
            'cd /d "%~dp0"',
            "call npm run build",
            "echo.",
            "if exist dist\\ (echo OK - pasta dist\\ pronta.) else (echo Falha no build.)",
            "pause",
        ])
        print(f"{G}OK Iniciar-ERP.bat e Build-Producao.bat{X}")
        desktop = Path.home() / "Desktop"
        if not desktop.exists():
            desktop = Path(os.environ.get("USERPROFILE", "")) / "Desktop"
        if desktop.exists():
            lnk = str(desktop / f"{APP}.lnk").replace("\\", "\\\\")
            tgt = str(ROOT / "Iniciar-ERP.bat").replace("\\", "\\\\")
            wd = str(ROOT).replace("\\", "\\\\")
            ps = (
                "$ws = New-Object -ComObject WScript.Shell; "
                f'$s = $ws.CreateShortcut("{lnk}"); '
                f'$s.TargetPath = "{tgt}"; '
                f'$s.WorkingDirectory = "{wd}"; '
                f'$s.Description = "{APP}"; '
                "$s.Save()"
            )
            subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True)
            print(f"{G}OK Atalho no Desktop{X}")

    print(f"""
{G}{B}======================================================================
  INSTALACAO CONCLUIDA - {APP} v{VERSION}
======================================================================{X}
  Pasta:    {ROOT}
  Iniciar:  Iniciar-ERP.bat   ou   npm run dev
  URL:      http://localhost:{PORT}
  Build:    npm run build
  SQL:      supabase/migrations/ -> painel Supabase
{G}======================================================================{X}
""")
    ans = input("Iniciar o ERP agora? [S/n]: ").strip().lower()
    if ans in ("", "s", "sim", "y", "yes"):
        os.chdir(ROOT)
        run("npm run dev", check=False)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n{Y}Cancelado.{X}")
        sys.exit(130)
