import zipfile
import io
import os
import base64

# Collect all project files cleanly (excluding node_modules, .git, dist, zip, tar.gz)
buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, dirs, files in os.walk('.'):
        if any(x in root for x in ['node_modules', '.git', 'dist', 'public/assets', '__pycache__', '/tmp']):
            continue
        for f in files:
            if f.endswith(('.zip', '.tar.gz', '.lock')) or f in ['comercio.zip', 'comercio.tar.gz', 'instalar.py', 'instalar_standalone.py', 'generate_installer.py']:
                continue
            path = os.path.join(root, f)
            arcname = os.path.relpath(path, '.')
            z.write(path, arcname)

payload = base64.b64encode(buf.getvalue()).decode('ascii')

script_template = '''#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
==============================================================================
INSTALADOR MESTRE DEFINITIVO - ERP COMERCIAL MULTILOJA & PDV OFFLINE
Ambiente: Linux Ubuntu com Python 3 / venv
Repositório: https://github.com/neimargomespvh/comercio.git
Banco: Supabase PostgreSQL com RLS e Sincronização Outbox
==============================================================================
"""

import os
import sys
import io
import shutil
import base64
import zipfile
import subprocess
from pathlib import Path

# Cores ANSI para Terminal
CYAN = "\\033[1;36m"
GREEN = "\\033[1;32m"
YELLOW = "\\033[1;33m"
RED = "\\033[1;31m"
RESET = "\\033[0m"
BOLD = "\\033[1m"

# Pacote completo do ERP embutido em Base64
EMBEDDED_ZIP = """{PAYLOAD}"""


def print_banner():
    os.system("clear" if os.name == "posix" else "cls")
    print(f"{CYAN}{BOLD}")
    print("======================================================================")
    print("       INSTALADOR PYTHON - ERP COMERCIAL MULTILOJA & PDV OFFLINE      ")
    print("      Supabase · GitHub · Linux Ubuntu (venv) · Node.js · React       ")
    print("======================================================================")
    print(f"{RESET}")


def run_command(cmd, check=True, cwd=None):
    print(f"{CYAN}> {cmd}{RESET}")
    result = subprocess.run(cmd, shell=True, cwd=cwd)
    if check and result.returncode != 0:
        print(f"{RED}Erro ao executar comando: {cmd}{RESET}")
        sys.exit(result.returncode)
    return result.returncode


def step_extract():
    print(f"\\n{BOLD}[1/5] Implantando Arquivos do ERP no Diretório Local...{RESET}")
    current_dir = Path.cwd()
    downloads_dir = Path.home() / "Downloads"

    # Se package.json e src já estiverem no diretório
    if (current_dir / "package.json").exists() and (current_dir / "src").exists():
        print(f"{GREEN}✓ Arquivos do projeto já estão presentes em {current_dir}!{RESET}")
        return True

    # Tenta extrair comercio.zip local ou em ~/Downloads se existir e for válido
    candidate_zips = [
        current_dir / "comercio.zip",
        downloads_dir / "comercio.zip",
    ]
    extracted = False
    for zip_path in candidate_zips:
        if zip_path.exists():
            try:
                with zipfile.ZipFile(zip_path, "r") as z:
                    if z.testzip() is None:
                        print(f"{GREEN}✓ Arquivo zip válido encontrado:{RESET} {zip_path}")
                        z.extractall(current_dir)
                        extracted = True
                        break
            except Exception:
                pass

    # Se não houver arquivo zip no disco, extrai diretamente o payload embutido
    if not extracted:
        print("Extraindo arquivos diretamente do pacote mestre integrado...")
        try:
            raw_data = base64.b64decode(EMBEDDED_ZIP.strip())
            with zipfile.ZipFile(io.BytesIO(raw_data), "r") as z:
                z.extractall(current_dir)
            print(f"{GREEN}✓ Todos os arquivos e pastas extraídos com 100% de integridade!{RESET}")
            extracted = True
        except Exception as e:
            print(f"{RED}Falha ao extrair pacote embutido: {e}{RESET}")
            sys.exit(1)

    return True


def step_check_node():
    print(f"\\n{BOLD}[2/5] Verificando Motor Node.js & npm...{RESET}")
    has_node = shutil.which("node") is not None
    node_ok = False

    if has_node:
        try:
            ver_output = subprocess.check_output(["node", "-v"], text=True).strip()
            major_ver = int(ver_output.replace("v", "").split(".")[0])
            if major_ver >= 18:
                node_ok = True
                print(f"{GREEN}✓ Node.js {ver_output} e npm detectados.{RESET}")
        except Exception:
            pass

    if not node_ok:
        print(f"{YELLOW}Node.js não encontrado ou desatualizado. Instalando Node.js 20 LTS via apt...{RESET}")
        run_command("curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -")
        run_command("sudo apt-get install -y nodejs")
        print(f"{GREEN}✓ Node.js instalado com sucesso!{RESET}")


def step_npm_install():
    print(f"\\n{BOLD}[3/5] Instalando Dependências do ERP (React 19, Supabase, Tailwind)...{RESET}")
    if Path("package.json").exists():
        # Remove linha conflitante do esbuild se existir no package.json
        try:
            with open("package.json", "r", encoding="utf-8") as f:
                content = f.read()
            if '"esbuild":' in content:
                lines = [l for l in content.splitlines() if '"esbuild":' not in l]
                with open("package.json", "w", encoding="utf-8") as f:
                    f.write("\\n".join(lines) + "\\n")
        except Exception:
            pass

        # Executa npm install com fallback seguro para --legacy-peer-deps
        ret = run_command("npm install --legacy-peer-deps", check=False)
        if ret != 0:
            print(f"{YELLOW}Tentando com --force...{RESET}")
            run_command("npm install --force")
        print(f"{GREEN}✓ Dependências npm instaladas com sucesso!{RESET}")


def step_setup_supabase():
    print(f"\\n{BOLD}[4/5] Configuração do Banco de Dados Supabase (PostgreSQL & RLS)...{RESET}")
    env_file = Path(".env.local")
    if not env_file.exists():
        choice = input("Deseja configurar as chaves do Supabase agora? [S/n]: ").strip().lower()
        if choice in ("", "s", "sim", "y", "yes"):
            url = input("1. Project URL do Supabase (ex: https://xxx.supabase.co): ").strip()
            key = input("2. Chave Publishable / Anon: ").strip()
            ref = input("3. Project Reference ID [opcional]: ").strip()

            if url and key:
                env_content = f"VITE_SUPABASE_URL={url}\\nVITE_SUPABASE_PUBLISHABLE_KEY={key}\\n"
                with open(".env.local", "w", encoding="utf-8") as f:
                    f.write(env_content)
                os.chmod(".env.local", 0o600)
                print(f"{GREEN}✓ Arquivo .env.local gerado e protegido!{RESET}")

            if ref and shutil.which("supabase"):
                apply_mig = input("Deseja vincular o projeto e rodar a migração SQL agora via Supabase CLI? [S/n]: ").strip().lower()
                if apply_mig in ("", "s", "sim", "y", "yes"):
                    run_command(f"supabase link --project-ref {ref}", check=False)
                    run_command("supabase db push", check=False)
    else:
        print(f"{GREEN}✓ Arquivo .env.local já configurado.{RESET}")

    print(f"\\n{BOLD}Migração SQL com todas as tabelas e políticas RLS:{RESET}")
    print(f"Arquivo: {CYAN}supabase/migrations/20261106000001_initial_schema.sql{RESET}")
    print("Você pode executar esse SQL diretamente no editor SQL do painel do Supabase.")


def step_git_sync():
    print(f"\\n{BOLD}[5/5] Sincronização com o Repositório GitHub...{RESET}")
    repo_url = "https://github.com/neimargomespvh/comercio.git"

    if not Path(".git").exists():
        run_command("git init")
        run_command(f"git remote add origin {repo_url}", check=False)
        run_command("git branch -M main", check=False)

    run_command('git config user.email "neimargomespvh@gmail.com"', check=False)
    run_command('git config user.name "Neimar Gomes"', check=False)

    choice = input("Deseja comitar e enviar os arquivos ao GitHub agora? [S/n]: ").strip().lower()
    if choice in ("", "s", "sim", "y", "yes"):
        run_command("git add -A")
        run_command('git commit -m "feat: implantacao erp comercial multiloja com pdv offline e migrations supabase"', check=False)
        print("Enviando commits para origin main...")
        ret = run_command("git push -u origin main", check=False)
        if ret == 0:
            print(f"{GREEN}✓ Repositório GitHub atualizado com sucesso!{RESET}")
        else:
            print(f"{YELLOW}Aviso: Para enviar ao GitHub, certifique-se de configurar seu Personal Access Token ou chave SSH.{RESET}")
            print("Para enviar manualmente mais tarde: git push -u origin main")


def main():
    print_banner()
    step_extract()
    step_check_node()
    step_npm_install()
    step_setup_supabase()
    step_git_sync()

    print(f"\\n{GREEN}{BOLD}======================================================================")
    print("          IMPLANTAÇÃO MESTRE FINALIZADA COM SUCESSO! 🚀               ")
    print("======================================================================{RESET}")
    print(f"Diretório: {Path.cwd()}")
    print(f"Para iniciar o ERP: {CYAN}npm run dev{RESET}")
    print("Acesse no navegador: http://localhost:3000")
    print("======================================================================\\n")

    start_now = input("Deseja iniciar o servidor agora? [S/n]: ").strip().lower()
    if start_now in ("", "s", "sim", "y", "yes"):
        run_command("npm run dev")


if __name__ == "__main__":
    main()
'''

final_script = script_template.replace('{PAYLOAD}', payload)

with open('scripts/instalar.py', 'w', encoding='utf-8') as f:
    f.write(final_script)

with open('public/instalar.py', 'w', encoding='utf-8') as f:
    f.write(final_script)

print("Generated scripts/instalar.py and public/instalar.py successfully!")
