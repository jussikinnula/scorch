# The hero

The still and H.264 films in `client/front` and the AV1 films here are the picture at the top of the front page, and `site/public/preview.jpg` is made of the same. `logo.png` is the logo of the game as the title of a film: the same letters, cut of steel and traced in the same way. In the game the logo is still the drawn one (`client/components/LogoArt.tsx`). They are a scene of our own, traced in Blender: the tanks are the models of the field with depth (`godot/depth/tanks.gd`), and the land, the smoke, the fires and the sky are made by code. The pictures `game-*.jpg` are of the game itself.

From the root of the repository, with Godot, Blender 5 with an NVIDIA card, Python (numpy, scipy, Pillow) and ffmpeg:

```
godot --headless --path godot --script ../tools/hero/tanks.gd -- --out=<work>
blender --background --factory-startup --python tools/hero/hero.py -- --tanks=<work> --out=<work>/plates --width=1920
python tools/hero/film.py --plates=<work>/plates --video=<work>/frames --from=1.26
blender --background --factory-startup --python tools/hero/logo.py -- --out=<work>/logo.npy
python tools/hero/logo.py --light=<work>/logo.npy --out=site/src/assets/logo.png
python tools/hero/finish.py <work>/frames
```

`film.py --still=<picture> --at=<seconds>` shows one moment of the film, for trying a change. The film is ten seconds, has no sound, and ends where it begins; the still is its first picture, so that the film can begin over it unseen.
