# The load test of the backend

Bots play real games over real WebSockets against the real backend, more and more of them, until it is too slow (#579). They aim, fire and shop at the pace of people. It is a tool of a measurement, not part of the game.

It starts a backend of its own on this machine and takes no address, so it cannot be run against production.

## How to run it

```
npx ts-node --transpile-only --project tsconfig.server.json tools/load/run.ts small
```

| Scene         | What it is                                                                             |
| ------------- | -------------------------------------------------------------------------------------- |
| `small`       | Online games of 4 in turns, as most games are                                          |
| `synchronous` | Online games of 4 where everyone fires at the same time                                |
| `hotseat`     | Live hotseat games of a screen and 6 phones                                            |
| `heavy`       | Full live games: 10 players with the large weapons and 10 spectators                   |
| `reconnect`   | As `small`, and all the players lose their connection at once and come back            |
| `slow`        | As `heavy`, and 5 of the spectators of each game stop reading what they are sent       |
| `soak`        | Live games of 4 that are closed and opened all the time, to see whether memory is lost |

- `--rooms 10,20,30` sets how many rooms there are in each step, `--seconds 40` how long a step is measured (12 by default). `heavy` depends on what is fired, so give it at least 40 seconds and run it more than once.
- `--minutes 60` sets how long `soak` lasts (10 by default), and `--churn 2` how many rooms it changes in a second (1).
- `--cpu 0.5 --memory 512` is the plan of the server to test: by default the Starter plan of Render. The limits need Linux with control groups (v1) and the rights of root. Without them the test says that the server is not limited; then look at the `cpu %` column, of which the plan has 50.
- Run at most two at once on a machine of four processors, and nothing else.
- To see where the time goes, set `NODE_OPTIONS="--cpu-prof --cpu-prof-dir=<folder>"` and open the largest file in the developer tools of Chrome.

A step is good enough when 99 of 100 delays of the event loop are at most 50 ms and the memory is at most 70 % of the plan. The test stops at the first one that is not.

## The columns

`kept` are the rooms the server has, also those that everyone has left: it keeps them for five minutes. `loop` is the delay of the event loop, `ping` how long the server takes to answer a client, and `tick` how long moving all the shots takes, in milliseconds; `slow ticks` are those over 50 ms. `buffer` is the most that waited for one client: on one machine the operating system takes most of it, so it tells less than in production. `back s` is how long it took until everyone was back. `bots p99` is the delay of the bots themselves: when it is large, the step does not tell of the server. In `soak` the memory is cleaned before it is read, so the heap is what is really held.

## Results, 28 December 2026

With half a processor and 512 MB, as on the Starter plan, on a virtual machine in the cloud. The processors of Render can be faster or slower, and the network and Cloudflare are not in it, so these are a scale and not a promise.

| Scene         | Good enough                | What gave in at the next step                                                                                       |
| ------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `small`       | 400 rooms, 1600 clients    | 800 rooms: the processor is all in use, a delay of 75 ms                                                            |
| `synchronous` | 400 rooms, 1600 clients    | 800 rooms: the processor, a delay of 175 ms, and the memory at 439 MB                                               |
| `hotseat`     | 200 rooms, 1400 clients    | 400 rooms: the processor, a delay of 578 ms, and the memory at 366 MB                                               |
| `heavy`       | 20 to 50 rooms, up to 1000 | Depends on what is fired at once: two long runs held 50, but of two short ones one failed at 50 and the other at 20 |
| `reconnect`   | 200 rooms, 800 clients     | 400 rooms: a delay of 56 ms. Everyone was back in 1.3 s, and with 400 rooms in 2.8 s                                |
| `slow`        | 10 rooms, 50 of 200 stuck  | Not tried further. Those who do not read are disconnected by the heartbeat in a minute                              |

- **The processor gives in first**, the memory only after it.
- **Most of the time goes to sending**: 45 % of it in `heavy` is the writing of each message to each client by itself. The simulation is about 15 %, and `JSON.stringify`, which is done again for each client, only about 3 %.
- **No memory is lost.** In `soak`, with 2 rooms changed a second for 11 minutes, the heap grew to 157 MB in the first five minutes and stayed there. What grows are the rooms that everyone has left, which are kept for five minutes: about 0.2 MB each.
- **The limits of the server fit the plan**: 200 rooms, 50 of them online, and 2000 connections. 50 online games are far from the limit when they are as most games are, and at it when all of them are full and fire the largest weapons.
