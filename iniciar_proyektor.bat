@echo off
title Proyektor Fe Viva - Servidor Local
cd /d "D:\FE VIVA\tabernaculo-feviva-proyektor-main"

if not exist "node_modules" (
    echo Instalando dependencias por primera vez...
    call npm install --legacy-peer-deps
)

echo Iniciando servidor local y abriendo el navegador...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5173"
call npm run dev -- --port 5173 --open

pause
```[cite: 18]

También puedes buscar en YouTube *"fix npm error code ERESOLVE legacy peer deps"* si quieres ver un repaso visual rápido de cómo `npm` resuelve conflictos de dependencias.

<ElicitationsGroup message="Si al probar esto aparece otro mensaje:">
  <Elicitation label="Aún falla npm install" query="Aun con --legacy-peer-deps me sigue dando error en npm install. ¿Qué debo revisar?"/>
  <Elicitation label="Probar con Bun" query="Tengo Bun instalado y veo bun.lock en la carpeta. ¿Cómo lo configuro en el .bat?"/>
  <Elicitation label="Error al arrancar Vite" query="Ya instaló node_modules, pero al ejecutar npm run dev me marca un error de esbuild o Vite."/>
</ElicitationsGroup>

<FollowUp label="Want me to check how to update esbuild or vite in package.json if --legacy-peer-deps still fails?" query="Yes, show me how to check esbuild and vite versions in package.json if --legacy-peer-deps still gives an error."/>