# Rider and bike measurements (metres, +Y up, bike faces -Z, X to the rider's right)

## Bike (from lib/models/bike.js)
- wheel radius 0.34, wheelbase 1.10
- bottom bracket (crank axle) (0.000, 0.285, -0.455), crank length 0.165, pedals at x = ±0.152
- saddle top (0.000, 0.950, -0.225)
- right wrist on the grip (0.272, 1.081, -0.728) (left mirrored), bars swept back 14°
- head tube top (0.000, 0.780, -0.881), steering axis tilted 20° from vertical
- display on the stem (0, 1.094, -0.799)

## Rider as posed when sitting still
- hip centre (0, 1.005, -0.230); hips ±0.088 to the sides
- shoulders ±0.172 to the sides and 0.425 above the hip; neck 0.515 above the hip
- upper arm 0.30, forearm 0.27; thigh 0.44, shin 0.46
- wrists on the grips; soles on the pedals (x = ±0.125)
- the torso leans forward about 11° while sitting, up to 30° at speed; the head turns into the bends

## What the game drives every frame
- crank angle (pedals, feet, legs), steering angle (bars, hands, arms), lean, sway and standing on the pedals (torso), braking dip, head turn, bell (right hand)

## Export for the game
- glTF binary (.glb), metres, facing -Z, origin at the bottom bracket (0.000, 0.285, -0.455) so the model drops onto the bike
- clips: pedal (one crank turn, right pedal starting at the top), idle, brake, bell, look, steerL, steerR
- under 60 bones, under 30k triangles, textures up to 2048, file under 8 MB
