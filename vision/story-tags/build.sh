# Builds vision/tags.wasm, the printed-card reader of oStory, from the AprilTag library (BSD 2-Clause, University of Michigan).
# 1. Get its source: https://github.com/AprilRobotics/apriltag (the copy used here came with pupil-apriltags on PyPI)
# 2. python3 -m pip install ziglang==0.17.1        a C compiler that can make wasm
# 3. sh build.sh /path/to/apriltag
S=${1:?the folder with apriltag.c}; F="glue.c $S/apriltag.c $S/apriltag_quad_thresh.c $S/apriltag_pose.c $S/tag36h11.c"
for f in homography image_u8 image_u8x3 matd pnm g2d pam svd22 time_util workerpool zarray zhash zmaxheap; do F="$F $S/common/$f.c"; done
python3 -m ziglang cc -target wasm32-wasi -mexec-model=reactor -O3 -msimd128 -DNDEBUG -I"$S" -I"$S/common" $F -o ../tags.wasm -Wl,--strip-all
