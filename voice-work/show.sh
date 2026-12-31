# puts the samples and the training numbers into the log
cd say; for f in *.wav; do ffmpeg -loglevel error -y -i $f -ac 1 -b:a 64k ${f%.wav}.mp3; echo "FILE say/${f%.wav}.mp3 $(base64 -w0 ${f%.wav}.mp3)"; done
cd ..; [ ! -f run/metrics.jsonl ] || echo "FILE run/metrics.jsonl.gz $(gzip -c run/metrics.jsonl | base64 -w0)"
