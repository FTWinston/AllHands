# To test on an iPhone

Nobody working on this has had an iPhone to try it on, and Safari can't be tested here, so none of these are known to work. Tick each one off, with the phone and iOS version, as it's tried.

- [ ] **Pinch to zoom.** Untick it in the crew menu, then pinch the map, a card and a dialog: nothing should zoom. Tapping, dragging and scrolling a deck should still work. iPhones have ignored pages that try to stop this before. If it doesn't work, hide the setting and its notice on iPhones, rather than offer something that does nothing.
- [ ] **The zoom notice.** On a phone that hasn't been asked before, zoom in and back out. "Didn't mean to zoom?" should appear once, and never again after an answer.
- [ ] **Turning it off while zoomed in.** It should still be possible to pinch back out, and only then stop zooming.
- [ ] **The home swipe.** Drag cards up from the very bottom of the screen. It mustn't leave the game. If it does interrupt a drag, the card should go back to the hand without being played.
- [ ] **Locking the phone mid-game.** Unlock it after a minute. It should get back to its station by itself.
- [ ] **Staying awake.** Leave it alone in a game for longer than its auto-lock time. The screen should stay on. The game is served over plain HTTP, so this relies on playing a silent video. Then lock and unlock it, and leave it alone again, as locking it may have stopped the video.
- [ ] **On its side.** It should ask to be turned upright, as only Android can be kept that way up.

Vibration won't work, as Safari doesn't support it.
