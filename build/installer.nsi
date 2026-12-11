; Instaluesi Windows i Hegart Media Hub (NSIS).
; Ndërtohet nga build/build-win.mjs — mos e nis direkt.
Unicode true
!include "MUI2.nsh"
!include "x64.nsh"

!define APP "Hegart Media Hub"
!define EXE "HegartMediaHub.exe"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\HegartMediaHub"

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
; Gjuha e zgjedhur mbahet mend për përditësimet dhe çinstalimin.
!define MUI_LANGDLL_REGISTRY_ROOT HKLM
!define MUI_LANGDLL_REGISTRY_KEY "Software\${APP}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"
!define MUI_LANGDLL_ALLLANGUAGES
!define MUI_WELCOMEPAGE_TITLE "$(WelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(WelcomeText)"
!define MUI_FINISHPAGE_TITLE "$(FinishTitle)"
!define MUI_FINISHPAGE_TEXT "$(FinishText)"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "$(RunNow)"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchApp

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Albanian"
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_RESERVEFILE_LANGDLL

; ---------- Tekstet në tri gjuhë ----------
LangString WelcomeTitle ${LANG_ALBANIAN} "Mirë se vini në ${APP}"
LangString WelcomeTitle ${LANG_ENGLISH} "Welcome to ${APP}"
LangString WelcomeTitle ${LANG_ITALIAN} "Benvenuto in ${APP}"
LangString WelcomeText ${LANG_ALBANIAN} "Ky program ju lejon të dërgoni video dhe foto në Samsung Smart TV-të në rrjetin tuaj.$\r$\n$\r$\nInstaluesi do të:$\r$\n  • instalojë ${APP} në këtë PC$\r$\n  • krijojë ikonë në Desktop dhe Start Menu$\r$\n  • e nisë programin automatikisht kur ndizet PC-ja$\r$\n  • konfigurojë Windows Firewall që TV-të ta gjejnë$\r$\n$\r$\nKliko Next për të vazhduar."
LangString WelcomeText ${LANG_ENGLISH} "This program lets you send videos and photos to the Samsung Smart TVs on your network.$\r$\n$\r$\nThe installer will:$\r$\n  • install ${APP} on this PC$\r$\n  • create Desktop and Start Menu shortcuts$\r$\n  • start the program automatically with Windows$\r$\n  • configure Windows Firewall so the TVs can reach it$\r$\n$\r$\nClick Next to continue."
LangString WelcomeText ${LANG_ITALIAN} "Questo programma ti permette di inviare video e foto alle Smart TV Samsung della tua rete.$\r$\n$\r$\nL'installazione:$\r$\n  • installerà ${APP} su questo PC$\r$\n  • creerà le icone sul Desktop e nel menu Start$\r$\n  • avvierà il programma automaticamente con Windows$\r$\n  • configurerà Windows Firewall affinché le TV lo raggiungano$\r$\n$\r$\nFai clic su Avanti per continuare."
LangString FinishTitle ${LANG_ALBANIAN} "${APP} u instalua"
LangString FinishTitle ${LANG_ENGLISH} "${APP} is installed"
LangString FinishTitle ${LANG_ITALIAN} "${APP} è stato installato"
LangString FinishText ${LANG_ALBANIAN} "Programi punon në sfond dhe niset vetë sa herë ndizet PC-ja.$\r$\n$\r$\nPër të hapur panelin, kliko ikonën ${APP} në Desktop. Nga celulari: butoni Celulari në panel tregon kodin QR."
LangString FinishText ${LANG_ENGLISH} "The program runs in the background and starts automatically whenever the PC starts.$\r$\n$\r$\nTo open the panel, click the ${APP} icon on the Desktop. For your phone: the Phone button in the panel shows a QR code."
LangString FinishText ${LANG_ITALIAN} "Il programma funziona in background e si avvia automaticamente all'accensione del PC.$\r$\n$\r$\nPer aprire il pannello, fai clic sull'icona ${APP} sul Desktop. Dal telefono: il pulsante Telefono nel pannello mostra un codice QR."
LangString RunNow ${LANG_ALBANIAN} "Hape ${APP} tani"
LangString RunNow ${LANG_ENGLISH} "Open ${APP} now"
LangString RunNow ${LANG_ITALIAN} "Apri ${APP} ora"
LangString StopName ${LANG_ALBANIAN} "Ndalo ${APP}"
LangString StopName ${LANG_ENGLISH} "Stop ${APP}"
LangString StopName ${LANG_ITALIAN} "Arresta ${APP}"
LangString UninstallName ${LANG_ALBANIAN} "Çinstalo ${APP}"
LangString UninstallName ${LANG_ENGLISH} "Uninstall ${APP}"
LangString UninstallName ${LANG_ITALIAN} "Disinstalla ${APP}"
LangString Need64 ${LANG_ALBANIAN} "${APP} kërkon Windows 64-bit (Windows 10 ose 11)."
LangString Need64 ${LANG_ENGLISH} "${APP} requires 64-bit Windows (Windows 10 or 11)."
LangString Need64 ${LANG_ITALIAN} "${APP} richiede Windows a 64 bit (Windows 10 o 11)."
LangString AskDeleteData ${LANG_ALBANIAN} "Të fshihen edhe videot, fotot dhe lista e TV-ve?$\r$\n($LOCALAPPDATA\${APP})$\r$\n$\r$\nZgjidh Jo nëse do t'i ruash për një instalim të ardhshëm."
LangString AskDeleteData ${LANG_ENGLISH} "Also delete the videos, photos and the TV list?$\r$\n($LOCALAPPDATA\${APP})$\r$\n$\r$\nChoose No to keep them for a future installation."
LangString AskDeleteData ${LANG_ITALIAN} "Eliminare anche video, foto e l'elenco delle TV?$\r$\n($LOCALAPPDATA\${APP})$\r$\n$\r$\nScegli No per conservarli per una futura installazione."

Function .onInit
  SetRegView 64
  !insertmacro MUI_LANGDLL_DISPLAY
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "$(Need64)"
    Abort
  ${EndIf}
FunctionEnd

; Nis programin si përdorues i zakonshëm (jo si administrator).
Function LaunchApp
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
FunctionEnd

Section "Install"
  ; Ndal versionin e vjetër nëse po punon.
  nsExec::Exec 'taskkill /F /IM ${EXE}'
  ; Versioni i vjetër me emrin "TV Media Hub" (para riemërtimit): ndale dhe hiqe.
  nsExec::Exec 'taskkill /F /IM TVMediaHub.exe'
  Sleep 800
  nsExec::Exec 'netsh advfirewall firewall delete rule name="TV Media Hub"'
  SetShellVarContext all
  Delete "$DESKTOP\TV Media Hub.lnk"
  Delete "$SMSTARTUP\TV Media Hub.lnk"
  RMDir /r "$SMPROGRAMS\TV Media Hub"
  RMDir /r "$PROGRAMFILES64\TV Media Hub"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\TVMediaHub"
  DeleteRegKey HKLM "Software\TV Media Hub"
  SetShellVarContext current

  SetOutPath "$INSTDIR"
  File /r "${SRC}\*"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  SetShellVarContext all
  CreateDirectory "$SMPROGRAMS\${APP}"
  ; Hiq shkurtoret e vjetra (p.sh. në një gjuhë tjetër) para se t'i krijosh.
  Delete "$SMPROGRAMS\${APP}\*.lnk"
  CreateShortcut "$SMPROGRAMS\${APP}\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  CreateShortcut "$SMPROGRAMS\${APP}\$(StopName).lnk" "$INSTDIR\${EXE}" "--stop" "$INSTDIR\${EXE}" 0
  CreateShortcut "$SMPROGRAMS\${APP}\$(UninstallName).lnk" "$INSTDIR\uninstall.exe"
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

  ; Përditësimi automatik: detyrë e Windows që programi e nis pa dritaren UAC.
  ; Ekzekuton "HegartMediaHub.exe --self-update" me të drejtat më të larta të këtij përdoruesi;
  ; ai instalon vetëm instaluesin që serveri qendror ka publikuar (kontroll sha256).
  ; /ST 00:00 pa datë: detyra s'niset vetë kurrë, vetëm me "schtasks /Run".
  nsExec::Exec 'schtasks /Create /F /TN "Hegart Media Hub Update" /TR "\"$INSTDIR\${EXE}\" --self-update" /SC ONCE /ST 00:00 /RL HIGHEST'

  ; Përditësim në heshtje (/S): rinis programin në sfond si përdorues i zakonshëm.
  ${If} ${Silent}
    SetShellVarContext all
    Exec '"$WINDIR\explorer.exe" "$SMSTARTUP\${APP}.lnk"'
    SetShellVarContext current
  ${EndIf}
SectionEnd

Function un.onInit
  SetRegView 64
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM ${EXE}'
  nsExec::Exec 'schtasks /Delete /F /TN "Hegart Media Hub Update"'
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
  MessageBox MB_YESNO|MB_ICONQUESTION "$(AskDeleteData)" /SD IDNO IDNO keep
    RMDir /r "$LOCALAPPDATA\${APP}"
  keep:
SectionEnd
