; ============================================================================
; Proyektor_FeViva v4.0.2 — Script de Instalador Único para Windows (Inno Setup 6)
; Repositorio: https://github.com/crisdavid010/tabernaculo-feviva-proyektor
; Salida     : Output\Proyektor_FeViva_Setup_4.0.2.exe
; ============================================================================

#define MyAppName "Proyektor_FeViva"
#define MyAppDisplayName "Proyektor Fe Viva"
#define MyAppVersion "4.0.2"
#define MyAppPublisher "Tabernáculo Fe Viva"
#define MyAppURL "https://github.com/crisdavid010/tabernaculo-feviva-proyektor"
#define MyAppLauncher "Iniciar_Proyektor.bat"

[Setup]
AppId={{8E9D4F21-7C4B-4B2A-A39F-1B74E6F3A402}
AppName={#MyAppDisplayName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppDisplayName} v{#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={autopf}\TabernaculoFeViva\{#MyAppName}
DefaultGroupName={#MyAppDisplayName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=Output
OutputBaseFilename=Proyektor_FeViva_Setup_{#MyAppVersion}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible x86compatible arm64
UninstallDisplayName={#MyAppDisplayName} v{#MyAppVersion}
VersionInfoVersion=4.0.2.0
VersionInfoCompany={#MyAppPublisher}
VersionInfoProductName={#MyAppDisplayName}
VersionInfoProductVersion={#MyAppVersion}
VersionInfoDescription=Instalador oficial de Proyektor_FeViva para Tabernáculo Fe Viva

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "Crear un acceso directo en el &Escritorio"; GroupDescription: "Accesos directos:"

[Files]
; Aplicación precompilada (requiere ejecutar 'npm run build' antes de compilar el .iss)
Source: "dist\*"; DestDir: "{app}\dist"; Flags: ignoreversion recursesubdirs createallsubdirs

; Recursos públicos y catálogos maestros (Biblia RV1960 y Cancioneros)
Source: "public\*"; DestDir: "{app}\public"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "datos_maestros\*"; DestDir: "{app}\datos_maestros"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist

; Runtime portable de Node.js (empaquetado automáticamente por CI o compilación local opcional)
Source: "runtime\*"; DestDir: "{app}\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist

; Servidor local de producción, hub de espejo en red, lanzador de escritorio y script de complementos
Source: "server-prod.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "server.ts"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "server\*"; DestDir: "{app}\server"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "Iniciar_Proyektor.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "scripts\install-deps.ps1"; DestDir: "{app}\scripts"; Flags: ignoreversion

; Metadatos y código fuente base para permitir recompilación local si se requiere
Source: "package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "package-lock.json"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "index.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "vite.config.ts"; DestDir: "{app}"; Flags: ignoreversion
Source: "tsconfig.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "src\*"; DestDir: "{app}\src"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppDisplayName}\{#MyAppDisplayName}"; Filename: "{app}\{#MyAppLauncher}"; WorkingDir: "{app}"; Comment: "Iniciar Proyektor Fe Viva v{#MyAppVersion}"
Name: "{autoprograms}\{#MyAppDisplayName}\Desinstalar {#MyAppDisplayName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppDisplayName}"; Filename: "{app}\{#MyAppLauncher}"; WorkingDir: "{app}"; Tasks: desktopicon; Comment: "Iniciar Proyektor Fe Viva v{#MyAppVersion}"

[Run]
; Verifica/instala Node.js portable (si no vino incluido) y asegura dist/ listo
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\install-deps.ps1"" -AppDir ""{app}"""; WorkingDir: "{app}"; StatusMsg: "Verificando e instalando complementos necesarios (Node.js / entorno local)..."; Flags: runhidden waituntilterminated

; Lanzar la aplicación al finalizar la instalación
Filename: "{app}\{#MyAppLauncher}"; WorkingDir: "{app}"; Description: "Iniciar {#MyAppDisplayName} v{#MyAppVersion} ahora"; Flags: postinstall nowait skipifsilent shellexec

[UninstallDelete]
Type: filesandordirs; Name: "{app}\dist"
Type: filesandordirs; Name: "{app}\runtime"
Type: filesandordirs; Name: "{app}\node_modules"
