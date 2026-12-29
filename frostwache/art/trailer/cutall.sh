cd $S/tr; rm -f p?.mp4
A=0 B=416 python3 edit.py p1.mp4 & A=416 B=832 python3 edit.py p2.mp4 & A=832 B=1248 python3 edit.py p3.mp4 & A=1248 python3 edit.py p4.mp4 & wait
printf "file p1.mp4\nfile p2.mp4\nfile p3.mp4\nfile p4.mp4\n" > list.txt
ffmpeg -v error -y -f concat -safe 0 -i list.txt -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart STILL-HERE-Trailer.mp4 && ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv STILL-HERE-Trailer.mp4; ls -la STILL-HERE-Trailer.mp4
