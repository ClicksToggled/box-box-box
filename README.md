# Box Box Box

A motor-racing property board game for 2 to 6 players, in the browser. Buy circuits and team towns, build grandstands, charge rent, and watch the weather: it changes every round and so do some rents.

An original, unofficial game. It is not connected to any racing series, team or driver.

There is no server to run. Players' browsers connect directly to each other.

**Play it:** https://clickstoggled.github.io/box-box-box/

Open the link, type your name and choose **Join the lobby**. The first person in is the leader and starts the race for everyone.

## Sponsor ads in the gravel trap

A player stuck in the gravel can press **Watch an ad**. A random video from `media/ads/` plays full screen with no skip, the turn clock waits, and when it ends the sponsor pays for a free push out.

The seven ads live in `media/ads/`. Each player works through all of them in a shuffled order before any repeats, and a new round puts the most recent ones last. To add one, put the MP4 in `media/ads/` and add its name to the list in `js/ads.js`. Race control's **Random meme** shows one of the pictures in `media/memes/` until the player closes it with the X.

## Race control's cheats

Race control has two tabs. **Pranks** sends sounds and screens; a small window in the corner shows you what they're seeing. A prank sent to Everyone reaches you too. **Cheats** opens once the race starts:

- **Perks, for you only:** 20% off everything (buying, building, rent and fines), Ghost car (you never pay rent) and Toll booth (everyone pays you double rent).
- **Money:** give any player money, burn some of theirs, pickpocket it into your own cash, or swap cash with them.
- **Places:** force buy any place, even one someone owns (they get its price), hand any place to anyone for free, add a free grandstand without the full set, or teleport your car to it.
- **Race:** rig your next roll, send a player into the gravel, give a free push or a tow pass, and empty the podium pot into your cash.

The host only accepts cheats from a player who joined with six spaces after their name. Money cheats leave no line in the race log.

## Put it online with GitHub Pages

1. Create a repository on GitHub and push these files to its `main` branch.
2. In the repository, open **Settings > Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two the game is at `https://YOUR-NAME.github.io/REPOSITORY/`.

On a free GitHub account the repository has to be public for Pages to work. Anyone with the link can join, though the page asks search engines not to list it.

## Play with friends

Send everyone the same link. Each person enters a name and selects **Join the lobby**. The first one in is the host and starts the game.

- For a second, separate lobby, add a word to the end of the link, such as `#friday`.
- Refreshing keeps your seat. If you closed the tab, join again with the same name.
- If someone drops out, their car drives itself until they return.
- If the host leaves, the next player takes over after about 20 seconds.

## Run it on your own computer

    python -m http.server 8123

Then open http://localhost:8123. Opening `index.html` directly does not work.

## Good to know

- Browsers find each other through the free public [PeerJS](https://peerjs.com) service. Strict school or office networks may block the connection.
- The host's browser runs the rules, so play with people you trust.

## Credits

- Circuit maps: [f1-circuits](https://github.com/bacinger/f1-circuits) by Tomislav Bacinger, MIT licence.
- Icons: [Phosphor](https://phosphoricons.com), MIT licence.

Keep the `licenses` folder with the game.

## Files

| File | What it does |
| --- | --- |
| `js/board.js` | Spaces, prices, radio messages, colours |
| `js/engine.js` | The rules |
| `js/bot.js` | Computer players |
| `js/room.js` | Lobby, connections, hosting |
| `js/app.js` | The interface |
| `js/lid.js` | The helmet drawing, recoloured for each player |
| `js/art.js` | Dice, badges, home screen map and sounds |
| `js/teams.js` | Race numbers, radio colours and team emblems |
| `audio/team-radio.mp3` | The team radio sound |
| `js/tracks.js` | Circuit layouts |
| `js/icons.js` | Icons |
| `js/logo.js` | The Box Box Box logo and app icon |
| `brand/` | The logo and icons as picture files, with the other logo ideas in `ideas/` |
| `tools/preview.js` | Packs a bots-only preview into one page |
| `test/simulate.js` | Plays 400 full games to check the rules (`npm test`) |
