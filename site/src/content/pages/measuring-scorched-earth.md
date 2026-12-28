---
title: "How Scorched Earth was measured"
head: "How Scorched Earth 1.5 was measured, frame by frame"
description: "How the physics of Scorched Earth 1.5 were found out by running it in an emulator and measuring its screen: gravity, wind, thick air, falls and what surprised us."
lead: "Nobody remembers how fast a shell fell in 1995. To make Scorch feel right, version 1.5 of Scorched Earth was run in an emulator, its screen was recorded, and the numbers were read from the pictures. This is how it was done and what came out."
name: "Measuring the original"
guide: true
---

## Making a game repeat itself

The original runs in DOSBox-X, an emulator of a PC with DOS. It makes its land and places its tanks from the clock of the computer. So the clock is set to the same moment before each start, and the keys are pressed by a script at the same times. Then every run is the same game, and one shot can be fired again and again with one thing changed.

The emulator records the screen at 70 pictures a second. The game has a setting that leaves the path of every shot on the screen, and that made much of the work simple: read the dots of the path, and find the curve that fits them.

## The shots

Fourteen shots without wind, at three angles, fitted a parabola to within about a pixel. So a shell in the original flies as a thrown stone in a textbook: only gravity acts on it, and its speed follows the power exactly.

The setting Gravity turned out to be the very number that the game adds to the falling speed at each step, in pixels. At its default of 0.2 the fit gave 0.2, and at 0.5 it gave 0.46 and 0.48.

## The wind

Shots fired straight up show the wind best, as nothing else moves them to the side. The wind is a steady push: each unit of it adds 0.0005 pixels a step to the speed at every step, so a wind of 400 would push as hard as gravity pulls.

How strong is the wind usually? For that, 54 games were started and the wind was read from each. The highest wind that the settings allowed was 200. This is what came:

| Wind       | Games |
| ---------- | ----- |
| 0 to 49    | 47    |
| 50 to 99   | 3     |
| 100 to 140 | 4     |
| Over 140   | 0     |

Half of them were under 28. The setting is a ceiling, and the wind is seldom near it.

With Changing Wind on, the wind moved after every shot by between 0 and 5 units. In one long round it went from 7 to 59 in 69 shots, always blowing the same way.

## The same game was not the same for everyone

This was a surprise. The original could be run in several graphics modes, and the wind pushes a shot by as many pixels in all of them. But the default mode is only 360 pixels wide, and another one is 640. Against the width of the screen, the wind of the default mode is 1.8 times as strong.

So two people who remember the wind of Scorched Earth differently can both be right. Scorch had to choose one, and follows the mode that is 640 pixels wide.

## Thick air

The setting Air Viscosity slows the shots down. Two ideas were tried against the recorded paths. A drag that grows with the square of the speed, as that of real air does, fitted badly. A plain one, where the shot loses the same part of its speed at every step, fitted to within half a pixel. The part lost is the viscosity divided by itself plus 36. The 36 is what fits the measurements, not a number read from the game.

## Falling

To measure a fall, a tank fired a Riot Bomb straight up. It came down on the tank, took the ground from under it, and did not hurt it otherwise. Ten tanks later the rule was clear: a fall takes 2 energy for each pixel, from the very first one.

It also came out that the setting that should keep tanks from falling does not do so in version 1.5. The manual says that it does, but all four tanks that were tried fell, and were hurt as before.

## What is not copied

Measuring tells what the original does. It does not always tell what is best to play.

- **A Baby Missile that lands on a tank destroys it** in the original. In Scorch it takes at most half of the energy, since otherwise the one weapon that never runs out would decide every round.
- **The wind of a new game is milder.** The highest is 100 in Scorch and 200 in the original. The host can set it back.
- **How long a step takes** was not measured, as it depended on the speed of the computer. Scorch has chosen a pace where a shot over the whole field at 45 degrees takes three seconds.

Some things are still not known, and the notes say so. All of them, with the numbers behind this page, are in [the source of the game](https://github.com/jussikinnula/scorch/blob/main/docs/ORIGINAL.md).

What these numbers mean when you play is on the page [Aiming in the wind](../aiming-in-the-wind/), and the story of the original is on the page [History](../history/).
