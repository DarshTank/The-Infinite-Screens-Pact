; Installer for the projector agent (Inno Setup 6).
;
; Build (from agent/):  ISCC.exe build\installer.iss /DAppVersion=0.1.0
; Output: agent\build\Output\ScreensPactSetup.exe
;
; Per-user install into %LOCALAPPDATA%\Programs: no UAC prompt, and every
; registry entry lives under HKCU.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

#define AppName "The Infinite Screens Pact"
#define ShortName "Screens Pact"
#define AppExe "ScreensPactAgent.exe"

[Setup]
; Never change AppId: it lets an upgrade replace an existing install.
AppId={{5B1E6C2A-7D44-4E8F-9A63-1F2C8D7E4B90}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppName}
DefaultDirName={autopf}\{#ShortName}
DefaultGroupName={#ShortName}
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=Output
OutputBaseFilename=ScreensPactSetup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
CloseApplications=yes
RestartApplications=no
SetupIconFile=pact.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName} projector agent

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "autostart"; Description: "Start the projector agent with my computer"; GroupDescription: "Options:"

[Files]
Source: "..\dist\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#ShortName} projector agent"; Filename: "{app}\{#AppExe}"
Name: "{group}\Uninstall {#ShortName}"; Filename: "{uninstallexe}"

[Registry]
; Start with my computer (the tray menu can toggle the same value).
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; \
  ValueName: "ScreensPact"; ValueData: """{app}\{#AppExe}"" --background"; \
  Tasks: autostart; Flags: uninsdeletevalue
; Right-click "Open with The Infinite Screens Pact" for common video files.
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mkv\shell\ScreensPact"; ValueType: string; ValueName: ""; ValueData: "Open with {#AppName}"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mkv\shell\ScreensPact"; ValueType: string; ValueName: "Icon"; ValueData: "{app}\{#AppExe}"
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mkv\shell\ScreensPact\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" --open ""%1"""
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mp4\shell\ScreensPact"; ValueType: string; ValueName: ""; ValueData: "Open with {#AppName}"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mp4\shell\ScreensPact"; ValueType: string; ValueName: "Icon"; ValueData: "{app}\{#AppExe}"
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mp4\shell\ScreensPact\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" --open ""%1"""
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.avi\shell\ScreensPact"; ValueType: string; ValueName: ""; ValueData: "Open with {#AppName}"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.avi\shell\ScreensPact"; ValueType: string; ValueName: "Icon"; ValueData: "{app}\{#AppExe}"
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.avi\shell\ScreensPact\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" --open ""%1"""
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mov\shell\ScreensPact"; ValueType: string; ValueName: ""; ValueData: "Open with {#AppName}"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mov\shell\ScreensPact"; ValueType: string; ValueName: "Icon"; ValueData: "{app}\{#AppExe}"
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.mov\shell\ScreensPact\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" --open ""%1"""

[Run]
Filename: "{app}\{#AppExe}"; Description: "Start the projector agent and link this laptop"; \
  Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM {#AppExe}"; Flags: runhidden; RunOnceId: "StopAgent"
