; Instaluesi Windows i TV Media Hub (NSIS).
; Ndërtohet nga build/build-win.mjs — mos e nis direkt.
Unicode true
!include "MUI2.nsh"
!include "x64.nsh"

!define APP "TV Media Hub"
!define EXE "TVMediaHub.exe"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\TVMediaHub"

Name "${APP}"
OutFile "${OUTFILE}"
InstallDir "$PROGRAMFILES64\${APP}"
InstallDirRegKey HKLM "Software\${APP}" "InstallDir"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
BrandingText "${APP} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=0 "ProductName" "${APP}"
VIAddVersionKey /LANG=0 "FileDescription" "Instaluesi i ${APP}"
VIAddVersionKey /LANG=0 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "LegalCopyright" "${APP}"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Mirë se vini në ${APP}"
!define MUI_WELCOMEPAGE_TEXT "Ky program ju lejon të dërgoni video dhe foto në Samsung Smart TV-të në rrjetin tuaj.$\r$\n$\r$\nInstaluesi do të:$\r$\n  • instalojë ${APP} në këtë PC$\r$\n  • krijojë ikonë në Desktop dhe Start Menu$\r$\n  • e nisë programin automatikisht kur ndizet PC-ja$\r$\n  • konfigurojë Windows Firewall që TV-të ta gjejnë$\r$\n$\r$\nKliko Next për të vazhduar."
!define MUI_FINISHPAGE_TITLE "${APP} u instalua"
!define MUI_FINISHPAGE_TEXT "Programi punon në sfond dhe niset vetë sa herë ndizet PC-ja.$\r$\n$\r$\nPër të hapur panelin, kliko ikonën ${APP} në Desktop."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Hape ${APP} tani"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchApp

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Albanian"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "${APP} kërkon Windows 64-bit (Windows 10 ose 11)."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

; Nis programin si përdorues i zakonshëm (jo si administrator).
Function LaunchApp
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
FunctionEnd

Section "Install"
  ; Ndal versionin e vjetër nëse po punon.
  nsExec::Exec 'taskkill /F /IM ${EXE}'
  Sleep 800

  SetOutPath "$INSTDIR"
  File /r "${SRC}\*"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  SetShellVarContext all
  CreateDirectory "$SMPROGRAMS\${APP}"
  CreateShortcut "$SMPROGRAMS\${APP}\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  CreateShortcut "$SMPROGRAMS\${APP}\Ndalo ${APP}.lnk" "$INSTDIR\${EXE}" "--stop" "$INSTDIR\${EXE}" 0
  CreateShortcut "$SMPROGRAMS\${APP}\Çinstalo ${APP}.lnk" "$INSTDIR\uninstall.exe"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  ; Nisja automatike me Windows (në sfond, pa hapur browser-in).
  CreateShortcut "$SMSTARTUP\${APP}.lnk" "$INSTDIR\${EXE}" "--background" "$INSTDIR\${EXE}" 0

  ; Windows Firewall: lejo TV-të të lidhen me programin (zbulimi dhe shkarkimi i videove).
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${APP}"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="${APP}" dir=in action=allow program="$INSTDIR\${EXE}" enable=yes profile=any'

  ; Regjistrimi te "Apps & features" për çinstalim.
  WriteRegStr HKLM "Software\${APP}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "${REGKEY}" "DisplayName" "${APP}"
  WriteRegStr HKLM "${REGKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${REGKEY}" "Publisher" "${APP}"
  WriteRegStr HKLM "${REGKEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKLM "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${REGKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKLM "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${REGKEY}" "NoRepair" 1
  WriteRegDWORD HKLM "${REGKEY}" "EstimatedSize" ${SIZE_KB}
SectionEnd

Function un.onInit
  SetRegView 64
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM ${EXE}'
  Sleep 800
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${APP}"'

  SetShellVarContext all
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMSTARTUP\${APP}.lnk"
  RMDir /r "$SMPROGRAMS\${APP}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKLM "${REGKEY}"
  DeleteRegKey HKLM "Software\${APP}"

  SetShellVarContext current
  MessageBox MB_YESNO|MB_ICONQUESTION "Të fshihen edhe videot, fotot dhe lista e TV-ve?$\r$\n($LOCALAPPDATA\${APP})$\r$\n$\r$\nZgjidh Jo nëse do t'i ruash për një instalim të ardhshëm." /SD IDNO IDNO keep
    RMDir /r "$LOCALAPPDATA\${APP}"
  keep:
SectionEnd
