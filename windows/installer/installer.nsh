; BeckScreen, based on TwinDesk — Copyright (C) 2026 inukaasith. GPL-3.0, see LICENSE.
; NSIS hooks for electron-builder (installer/build.js). The installer runs elevated (per-machine),
; so it adds the same firewall rules the app's Fix button would (firewall.js), for every network
; profile so a standard account on a Public network never needs Fix; the uninstaller removes them. A helper (or our adb server) left running would lock its .exe, so it is stopped first.
; Stopped while it drove another computer, its pointer would stay blank (HideCursor.cs): the
; recovery reloads the user's cursors only if a transparent replacement remains.

!define CURSOR_RECOVERY_HELPER "${__FILEDIR__}\..\..\windows-helper\bin\macshare-winhelper.exe"
!macro RecoverCursor
  InitPluginsDir
  File /oname=$PLUGINSDIR\BeckScreen-CursorRecovery.exe "${CURSOR_RECOVERY_HELPER}"
  nsExec::Exec '"$PLUGINSDIR\BeckScreen-CursorRecovery.exe" --recover-cursor'
!macroend

!macro customInit
  nsExec::Exec 'taskkill /f /im macshare-winhelper.exe'
  nsExec::Exec 'taskkill /f /im macshare-winhelper-multi.exe'
  nsExec::Exec 'taskkill /f /im macshare-calls.exe'
  !insertmacro RecoverCursor
  nsExec::Exec '"$INSTDIR\resources\app\windows\vendor\adb\adb.exe" kill-server'
  !ifmacrodef fullKvmInit
    !insertmacro fullKvmInit
  !endif
!macroend

!macro customUnInit
  nsExec::Exec 'taskkill /f /im macshare-winhelper.exe'
  nsExec::Exec 'taskkill /f /im macshare-winhelper-multi.exe'
  nsExec::Exec 'taskkill /f /im macshare-calls.exe'
  !insertmacro RecoverCursor
  nsExec::Exec '"$INSTDIR\resources\app\windows\vendor\adb\adb.exe" kill-server'
!macroend

; In place of electron-builder's "BeckScreen is running, close it" check, before the old version's
; uninstaller and the file copy: a running BeckScreen is closed rather than asked about, and the old
; app folder goes, so every file is the new version's (none left over from earlier releases).
!macro customCheckAppRunning
  nsExec::Exec 'taskkill /f /t /im BeckScreen.exe'
  nsExec::Exec 'taskkill /f /im macshare-winhelper.exe'
  nsExec::Exec 'taskkill /f /im macshare-winhelper-multi.exe'
  nsExec::Exec 'taskkill /f /im macshare-calls.exe'
  !insertmacro RecoverCursor
  Sleep 500
  RMDir /r "$INSTDIR\resources\app"
!macroend

!macro customInstall
  ; Renamed from MacShare: its rules (and its Program Files folder's exe) go.
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MacShare"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="MacShare (TCP 47800)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen" program="$INSTDIR\BeckScreen.exe"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="BeckScreen" dir=in action=allow program="$INSTDIR\BeckScreen.exe" profile=any enable=yes'
  ; This PC also listens (PC ↔ PC host), so the port gets its own rule.
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen (TCP 47800)"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="BeckScreen (TCP 47800)" dir=in action=allow protocol=TCP localport=47800 program="$INSTDIR\BeckScreen.exe" profile=any enable=yes'
  ; A phone: adb finds its wireless debugging over mDNS (phone-bridge.js).
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen (adb)"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="BeckScreen (adb)" dir=in action=allow program="$INSTDIR\resources\app\windows\vendor\adb\adb.exe" profile=any enable=yes'
  ; The input lane in the helper (native/tdfast, Lane.cs): its UDP socket is the helper's.
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen (input lane)"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="BeckScreen (input lane)" dir=in action=allow protocol=UDP program="$INSTDIR\resources\app\windows-helper\bin\macshare-winhelper.exe" profile=any enable=yes'
  ; The phone as a drive goes through Windows' WebDAV client (phonedrive.js), which refuses files
  ; over 50 MB unless this says otherwise: 4 GB, its maximum (read when WebClient next starts).
  nsExec::Exec 'reg add HKLM\SYSTEM\CurrentControlSet\Services\WebClient\Parameters /v FileSizeLimitInBytes /t REG_DWORD /d 4294967295 /f'
  ; Calls on this PC (callaudio.js): Windows adds the calls' sparse package (an identity for
  ; macshare-calls.exe) only when it trusts its certificate, self-signed: trusted for app packages
  ; only (TrustedPeople, not a root). The app registers the package per user when Calls needs it.
  IfFileExists "$INSTDIR\resources\app\windows-helper\bin\beckscreen-calls.cer" 0 +2
  nsExec::Exec 'certutil -f -addstore TrustedPeople "$INSTDIR\resources\app\windows-helper\bin\beckscreen-calls.cer"'
  !ifmacrodef fullKvmInstall
    !insertmacro fullKvmInstall
  !endif
!macroend

!macro customUnInstall
  ; Camera › Virtual camera (vcam.js): the camera and its media source, but not on an update (the
  ; new version keeps them, so it needs no administrator prompt again).
  ${ifNot} ${isUpdated}
    nsExec::Exec '"$INSTDIR\resources\app\windows-helper\bin\beckscreen-vcam.exe" remove'
    nsExec::Exec 'cmd /c for %f in ("%ProgramData%\BeckScreen\vcam\beckscreen-vcam-*.dll") do "%SystemRoot%\System32\regsvr32.exe" /u /s "%f"'
    ; $APPDATA for all users: ProgramData
    SetShellVarContext all
    RMDir /r "$APPDATA\BeckScreen\vcam"
  ${endIf}
  ; Calls on this PC: its package (this user's) and its certificate.
  nsExec::Exec 'powershell -NoProfile -NonInteractive -Command "Get-AppxPackage -Name BeckScreen.Calls | Remove-AppxPackage"'
  nsExec::Exec 'certutil -delstore TrustedPeople BeckScreen'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen" program="$INSTDIR\BeckScreen.exe"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen (TCP 47800)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen (adb)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="BeckScreen (input lane)"'
  ; The pinned Mac apps' Start menu folder is per user (the app makes it in Roaming).
  SetShellVarContext current
  RMDir /r "$APPDATA\Microsoft\Windows\Start Menu\Programs\BeckScreen Apps"
  RMDir /r "$APPDATA\Microsoft\Windows\Start Menu\Programs\MacShare Apps"
  ; Explorer › Send to › "<peer> (BeckScreen)" (sendto.js).
  Delete "$APPDATA\Microsoft\Windows\SendTo\* (BeckScreen).lnk"
  Delete "$APPDATA\Microsoft\Windows\SendTo\* (MacShare).lnk"
  ; Explorer's right-click › BeckScreen (explorer.js) and the beckscreen: links (a toast's Copy)
  DeleteRegKey HKCU "Software\Classes\*\shell\BeckScreen"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\BeckScreen"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\BeckScreen"
  DeleteRegKey HKCU "Software\Classes\beckscreen"
  SetShellVarContext all
  !ifmacrodef fullKvmUnInstall
    !insertmacro fullKvmUnInstall
  !endif
!macroend
