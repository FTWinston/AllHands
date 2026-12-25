# To test on a Mac

Nobody working on this has a Mac. GitHub's build and test the app (see Packaging in `CLAUDE.md`), but they're virtual machines with no camera notch, no speakers and no phones, and they open an app that was never downloaded. None of these are known to work. Tick each one off, with the Mac and macOS version, as it's tried.

Get the `all-hands-mac` artifact from a run of the Package workflow on GitHub.

- [ ] **Opening it.** Drag it out of the `.dmg` into Applications, and open it. macOS should refuse the first time, as Apple hasn't checked it, and then offer **Open Anyway** in System Settings, under Privacy & Security. If it says the app is damaged instead, the signature is wrong.
- [ ] **Joining on a phone.** Scan the code in the lobby. macOS shouldn't ask about the local network, as the app only answers phones, but with its firewall on it should ask whether to accept incoming connections. Check that phones can join after allowing that, and what happens the next time the app is opened, or updated.
- [ ] **Fullscreen with a camera notch.** Nothing should be hidden behind it, in the menu or in a game.
- [ ] **Leaving fullscreen.** From the View menu, and by moving the pointer to the top of the screen. The window should have its usual frame, and go back to fullscreen properly.
- [ ] **Changing displays.** Plug in or unplug another display mid-game, and change the display's resolution. The game should still fill its screen. `keepFillingDisplay` isn't used on a Mac, as macOS should do this itself.
- [ ] **Quitting mid-game.** With Cmd+Q, from the Dock, and with the window's close button. Phones should be told straight away, and hosting again should work.
- [ ] **Logging out mid-game.** The app stops its server before it quits, which may cancel logging out or shutting down the first time.
- [ ] **How it runs.** The frame rate on a Retina display, and the music.
- [ ] **The Resolution setting.** In Settings, while fullscreen. Each choice should fill the screen without looking stretched, and be faster the lower it is. The screen should get its own resolution back on switching to another app, leaving fullscreen, quitting, and force quitting. GitHub's Mac has a made-up display, so this has never changed a real one, a Retina one, or one with a camera notch.
- [ ] **Staying awake.** Leave a game alone for longer than the display takes to sleep.
- [ ] **Setting the address by hand.** Edit `server.json` inside the app (see `project-guidance.md`), and see whether it still opens, as that breaks its signature.
- [ ] **Other versions.** It says it needs macOS 13, as Electron does, but has only ever been run on macOS 15.

It isn't built for Macs with Intel processors. Before giving it to strangers, it needs signing and notarising with a paid Apple developer account, and an icon.
