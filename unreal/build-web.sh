#!/usr/bin/env bash
# Rebuild in a fresh directory. Stages never overlap the source tree or the last runnable build.
set -eo pipefail
: "${UE_ROOT:?Set UE_ROOT to the Unreal directory containing Engine}"
: "${WASM_EMSDK_ROOT:?Set WASM_EMSDK_ROOT to the activated emsdk directory}"
: "${1:?Pass an empty build directory outside the project}"
if (( EUID == 0 )); then echo 'Run the Unreal editor under a regular user account.' >&2; exit 1; fi
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
work=$(cd "$1" && pwd)
if [[ -n $(ls -A "$work") ]]; then echo "Build directory must be empty: $work" >&2; exit 1; fi
# Prepare the same validated models that the browser art review exports.
# Run before emsdk_env so that the application's Node version stays in charge.
mkdir "$work/AstraPilot"
cp -R "$here"/AstraPilot/{AstraPilot.uproject,Config,Source} "$work/AstraPilot/"
node "$here/../tools/export-art.mjs" "$work/art"
node "$here/../tools/ue-art.mjs" "$work/art" "$work/AstraPilot/Source/AstraPilot/ArtData.inl"
export WASM_EMSDK_ROOT
source "$WASM_EMSDK_ROOT/emsdk_env.sh"
uat="$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
"$uat" -WaitForUATMutex Turnkey -command=VerifySdk -platform=Wasm -utf8output | tee "$work/sdk.log"
grep -q 'Wasm: (Status=Valid' "$work/sdk.log"
linkFlags=''
packFlags=()
if [[ ${ASTRA_ITERATE:-0} == 1 ]]; then
  linkFlags='-WasmLinkOpt=-O1'
  packFlags+=('-AdditionalPackageOptions=-WasmNoBrotli')
fi
# File-backed cooking also works on hosts without an IPv6 Zen endpoint.
"$uat" -WaitForUATMutex BuildCookRun -project="$work/AstraPilot/AstraPilot.uproject" \
  -platform=Wasm -clientconfig=Shipping -build -SkipZenStore -cook -stage -pak -iostore \
  -package -archive -archivedirectory="$work/stage" -unattended -map=/Engine/Maps/Entry \
  -CookCultures=en -utf8output \
  -additionalcookeroptions="-NoSound -nullrhi -unattended -DDC=(InstalledEnginePak,Local) -NoCrashDialog -SkipZenStore" \
  "${packFlags[@]}" -UbtArgs="-MaxParallelActions=${ASTRA_BUILD_JOBS:-4} -NoUBA $linkFlags" 2>&1 | tee "$work/build.log"
python3 "$UE_ROOT/Engine/Platforms/Wasm/Build/Tools/deploy/check_stage.py" "$work/stage/Wasm" \
  --json "$work/stage-check.json"
