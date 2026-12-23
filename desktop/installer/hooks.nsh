; The edition page of the Windows installer, and what it installs. Tauri includes this file near the top of its NSIS
; script (tauri.conf.json bundle.windows.nsis.installerHooks), so the page declared here comes first.
;
; One installer carries the three editions as three folders of web files (web, web-business, web-play). The page asks
; which one; after the files are copied the other two folders are removed and the choice is written to edition.txt
; beside the app, which the app reads at start (desktop/src-tauri/src/lib.rs).
;
;   setup.exe /EDITION=full|business|play   choose without the page (silent /S, passive /P; winget installs "full")
;   setup.exe /FX=off                       no sound, no blinking, no machine font on the page
; The effects are also switches in desktop/installer/config.json: one set to false is not compiled in at all.
; Windows' own "show animations" setting turned off stops the blinking.

!include nsDialogs.nsh
!include LogicLib.nsh
!include WinMessages.nsh
!include "${__FILEDIR__}\generated\fx.nsh"

Var TncEdition ; full | business | play
Var TncFx      ; 1 = effects on for this run
Var TncMotion  ; 1 = Windows allows animation
Var TncDialog
Var TncStatus
Var TncCursor
Var TncFont
Var TncFull
Var TncBusiness
Var TncPlay
Var TncFxBox

!define TNC_STATUS_ON "$\u2588 TNC 426/430   READY   CHOOSE EDITION"
!define TNC_STATUS_OFF "   TNC 426/430   READY   CHOOSE EDITION"

Page custom TncEditionPage TncEditionLeave

; the choice when no page set it: /EDITION=, else what is installed already, else full
Function TncInitChoice
  ${If} $TncFx == ""
    StrCpy $TncFx 1
    ClearErrors
    ${GetOptions} $CMDLINE "/FX=" $0
    ${IfNot} ${Errors}
    ${AndIf} $0 == "off"
      StrCpy $TncFx 0
    ${EndIf}
    ${If} ${Silent}
      StrCpy $TncFx 0
    ${EndIf}
  ${EndIf}
  ${If} $TncEdition == ""
    StrCpy $1 ""
    ClearErrors
    ${GetOptions} $CMDLINE "/EDITION=" $1
    ${If} ${Errors}
    ${AndIf} ${FileExists} "$INSTDIR\edition.txt"
      FileOpen $0 "$INSTDIR\edition.txt" r
      FileRead $0 $1
      FileClose $0
    ${EndIf}
    StrCpy $TncEdition "full"
    ${If} $1 == "business"
      StrCpy $TncEdition "business"
    ${ElseIf} $1 == "play"
      StrCpy $TncEdition "play"
    ${EndIf}
  ${EndIf}
  ClearErrors
FunctionEnd

Function TncPlay
  ; $0 = file name in $PLUGINSDIR. SND_ASYNC | SND_NODEFAULT | SND_FILENAME
  ${If} $TncFx == 1
    System::Call 'winmm::PlaySoundW(w "$PLUGINSDIR\$0", p 0, i 0x20003)'
  ${EndIf}
FunctionEnd

Function TncEditionClick
  Pop $0
  !if ${TNC_FX_CRANK} == 1
    StrCpy $0 "tnc-crank.wav"
    Call TncPlay
  !endif
FunctionEnd

Function TncFxClick
  Pop $0
  ${NSD_GetState} $TncFxBox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $TncFx 1
  ${Else}
    StrCpy $TncFx 0
    System::Call 'winmm::PlaySoundW(p 0, p 0, i 0)' ; stop what is playing
    SendMessage $TncStatus ${WM_SETTEXT} 0 "STR:${TNC_STATUS_ON}"
  ${EndIf}
FunctionEnd

Function TncBlink
  ${If} $TncFx == 1
  ${AndIf} $TncMotion == 1
    ${If} $TncCursor == 1
      StrCpy $TncCursor 0
      SendMessage $TncStatus ${WM_SETTEXT} 0 "STR:${TNC_STATUS_OFF}"
    ${Else}
      StrCpy $TncCursor 1
      SendMessage $TncStatus ${WM_SETTEXT} 0 "STR:${TNC_STATUS_ON}"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function TncEditionPage
  ; passive installs and updates keep the edition that is installed
  ClearErrors
  ${GetOptions} $CMDLINE "/P" $0
  ${IfNot} ${Errors}
    Abort
  ${EndIf}
  ClearErrors
  ${GetOptions} $CMDLINE "/UPDATE" $0
  ${IfNot} ${Errors}
    Abort
  ${EndIf}
  ClearErrors
  Call TncInitChoice

  GetDlgItem $0 $HWNDPARENT 1037
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Choose edition"
  GetDlgItem $0 $HWNDPARENT 1038
  SendMessage $0 ${WM_SETTEXT} 0 "STR:One simulator, three ways in. Run this installer again to change."

  nsDialogs::Create 1018
  Pop $TncDialog
  ${If} $TncDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 14u "${TNC_STATUS_ON}"
  Pop $TncStatus
  StrCpy $TncCursor 1
  !if ${TNC_FX_FONT} == 1
    ${If} $TncFx == 1
      CreateFont $TncFont "Consolas" 11 700
      SendMessage $TncStatus ${WM_SETFONT} $TncFont 1
      SetCtlColors $TncStatus 0x35E06A 0x0B0E12
    ${EndIf}
  !endif

  ${NSD_CreateRadioButton} 0 20u 100% 12u "FULL"
  Pop $TncFull
  ${NSD_AddStyle} $TncFull ${WS_GROUP}
  ${NSD_OnClick} $TncFull TncEditionClick
  ${NSD_CreateLabel} 12u 32u 96% 10u "The program library with versions, tools, sharing and AI."
  Pop $0
  ${NSD_CreateRadioButton} 0 46u 100% 12u "BUSINESS"
  Pop $TncBusiness
  ${NSD_OnClick} $TncBusiness TncEditionClick
  ${NSD_CreateLabel} 12u 58u 96% 10u "The machine workspace at once: program on the left, 3D on the right."
  Pop $0
  ${NSD_CreateRadioButton} 0 72u 100% 12u "PLAY"
  Pop $TncPlay
  ${NSD_OnClick} $TncPlay TncEditionClick
  ${NSD_CreateLabel} 12u 84u 96% 10u "The workshop you walk around in, with both machines."
  Pop $0
  !if ${TNC_FX_FONT} == 1
    ${If} $TncFx == 1
      SendMessage $TncFull ${WM_SETFONT} $TncFont 1
      SendMessage $TncBusiness ${WM_SETFONT} $TncFont 1
      SendMessage $TncPlay ${WM_SETFONT} $TncFont 1
    ${EndIf}
  !endif
  ${If} $TncEdition == "business"
    ${NSD_Check} $TncBusiness
  ${ElseIf} $TncEdition == "play"
    ${NSD_Check} $TncPlay
  ${Else}
    ${NSD_Check} $TncFull
  ${EndIf}

  ${NSD_CreateLabel} 0 102u 100% 10u "All three run the same Klartext programs. Only the chosen edition is installed."
  Pop $0

  !if ${TNC_FX_SOUND}${TNC_FX_BLINK} != 00
    ${NSD_CreateCheckbox} 0 122u 100% 12u "Machine sound and blinking on this page"
    Pop $TncFxBox
    ${If} $TncFx == 1
      ${NSD_Check} $TncFxBox
    ${EndIf}
    ${NSD_OnClick} $TncFxBox TncFxClick
  !endif

  !if ${TNC_FX_SOUND} == 1
    InitPluginsDir
    File "/oname=$PLUGINSDIR\tnc-power.wav" "${__FILEDIR__}\generated\power.wav"
    StrCpy $0 "tnc-power.wav"
    Call TncPlay
  !endif
  !if ${TNC_FX_CRANK} == 1
    InitPluginsDir
    File "/oname=$PLUGINSDIR\tnc-crank.wav" "${__FILEDIR__}\generated\crank.wav"
  !endif
  !if ${TNC_FX_BLINK} == 1
    ; SPI_GETCLIENTAREAANIMATION: off when the user turned animations off in Windows
    StrCpy $TncMotion 1
    System::Call 'user32::SystemParametersInfoW(i 0x1042, i 0, *i 1 .r0, i 0)'
    ${If} $0 == 0
      StrCpy $TncMotion 0
    ${EndIf}
    ${NSD_CreateTimer} TncBlink 530
  !endif

  nsDialogs::Show

  !if ${TNC_FX_BLINK} == 1
    ${NSD_KillTimer} TncBlink
  !endif
FunctionEnd

Function TncEditionLeave
  StrCpy $TncEdition "full"
  ${NSD_GetState} $TncBusiness $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $TncEdition "business"
  ${EndIf}
  ${NSD_GetState} $TncPlay $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $TncEdition "play"
  ${EndIf}
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
  Call TncInitChoice
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; every edition's folder was just copied: keep the chosen one
  ${If} $TncEdition != "full"
    RMDir /r "$INSTDIR\web"
  ${EndIf}
  ${If} $TncEdition != "business"
    RMDir /r "$INSTDIR\web-business"
  ${EndIf}
  ${If} $TncEdition != "play"
    RMDir /r "$INSTDIR\web-play"
  ${EndIf}
  FileOpen $0 "$INSTDIR\edition.txt" w
  FileWrite $0 $TncEdition
  FileClose $0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$INSTDIR\edition.txt"
!macroend
