export CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome
cd $S/tr; for s in $*; do python3 stage.py $s 1920x804 film > log_$s.txt 2>&1; echo "$s exit $?"; done
