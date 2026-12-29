# The picture of the front page

The web and desktop games share the site's Blender battlefield. The tanks are the game's Godot models. The land, fires, smoke and lighting are made in `tools/hero/hero.py`. The shots and drifting smoke are animated in `tools/hero/film.py`. The [render instructions](../../site/src/assets/hero.md) reproduce the ten-second silent loop and its matching first frame.

The game loads `client/front/hero.jpg` first. Once the still is ready, it plays the H.264 film from the same folder at 720p in windows up to 1280 CSS pixels wide and at 1080p in larger windows. Both layers use the same crop, with the foreground tank on the right in portrait. Reduced motion and data saving keep the still on screen. If the browser reports dropping more than a third of the frames in the first three seconds, the game returns to the still.

The Godot prototype uses `client/assets/front.jpg`, the earlier painting that Jussi Kinnula made with ChatGPT for this game.
