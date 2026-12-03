# Changelog

Notable changes to this ESP32 companion.

## [v0.19.0]

### Features and improvements

- Add Blobby character with customizable appearances (#50)

## [v0.18.1]

### Features and improvements

- Count Copilot AI credits again: newer Copilot writes per-call usage records instead of running totals

## [v0.18.0]

### Features and improvements

- Add an isolated Aspire contributor development loop (#48)

- Add a character size setting to the desktop app


### Other changes

- Characters page: the name first, Free preview under it, and one short line

- Draw the character bigger on the AMOLED-2.06

- Keep effects and badges in place when the AMOLED-2.06 draws the character bigger

- Draw the character bigger on the round AMOLED-1.75

- Line up the buttons and controls in Settings

- Keep the screen alignment trim on screen in narrow Settings windows

- Keep the character in place when its size changes as the window reappears on Hyprland

- Remove SpriteRenderer's unused changed area

## [v0.17.0]

### Features and improvements

- Add the Waveshare AMOLED-2.06 board, show device details in Settings, and never guess the device or board

## [v0.16.2]

### Documentation

- Shorten the README Quick start and update its screenshots

- Shorten the README and move desktop app details to docs/desktop-app.md


### Features and improvements

- Add a README prompt that installs the desktop app with any coding agent

- Add a character gallery to the website with free Animal Pack previews

- Add the Halloween Pack previews to the website, and rename the character gallery to Buddies


### Fixes

- Fix button names that GitHub showed as Install v and Update to v

- Fix the website hero flash on load and the offset Get it on GitHub button

- Fix Install failing while Settings scans for Wi-Fi, and Show on desktop after an install


### Other changes

- Rename the website's Buddies page to Characters (characters.html)

## [v0.16.1]

### Build and maintenance

- Stop a hung Windows daemon test job after 20 minutes


### Fixes

- Fix the Grok live demo on the website, and deploy the site after each release

- Fix Codex detection in the new ChatGPT app, and flag a Codex too old to run the hooks

- Fix WSL agent detection, and warn about an old Codex in VS Code or WSL


### Other changes

- Show Grok and the Codex name in the overview video

## [v0.16.0]

### Features and improvements

- Rename the README to Agent Buddy and add the overview video project

- Add Grok as a fourth built-in character

- Support the ChatGPT, Claude, and GitHub Copilot desktop apps

## [v0.15.4]

### Documentation

- Say that the Windows app is code-signed in the release notes and README (#43)


### Other changes

- Rename the desktop app to Agent Buddy and remove the old Agent Companion install (#47)

## [v0.15.3]

### Other changes

- Never let a companion hook block a Copilot tool call (#44)

## [v0.15.2]

### Other changes

- Sign the Windows desktop apps with Azure Artifact Signing (#42)

## [v0.15.1]

### Other changes

- Scroll setup to the agent guide after the hook check (#41)

## [v0.15.0]

### Build and maintenance

- Board-aware firmware: per-board release ZIPs and board checks for USB installs (#39)


### Features and improvements

- Add the Waveshare ESP32-S3-Touch-LCD-1.54 as a second board (#35)

- Add Detect device to Settings (#40)


### Fixes

- Fix USB device detection on Windows on Arm, and Windows uninstall and Stop (#38)

## [v0.14.16]

### Other changes

- Let a setup rerun exit back to Settings (#37)

## [v0.14.15]

### Other changes

- Name the running task when Settings is busy (#36)

## [v0.14.14]

### Build and maintenance

- Make firmware builds reproducible and the engine fingerprint exact (#34)

## [v0.14.13]

### Other changes

- Try a failed firmware write again, and explain write errors (#33)

## [v0.14.12]

### Other changes

- Show USB install progress in the Device firmware row (#32)

## [v0.14.11]

### Fixes

- Fix silent audio on the 1.75-C board by detecting its audio clock pin (#30)


### Other changes

- Restart the USB serial port when it stops taking data (#28)

- Detect the 1.75-C as a board variant, and ignore bus errors (#31)

## [v0.14.10]

### Other changes

- Keep the service alive when the device stops reading its USB port (#27)

## [v0.14.9]

### Other changes

- Help the user when a USB firmware install needs download mode (#26)

## [v0.14.8]

### Features and improvements

- Reload a character pack that is added again under the same id (#24)


### Other changes

- Keep USB recovery closed when the device answers (#25)

## [v0.14.7]

### Other changes

- Count USB as connected only after the device answers (#23)

## [v0.14.6]

### Features and improvements

- Show the new character after an upload and drop a silent USB link (#22)

## [v0.14.5]

### Other changes

- Exit when the daemon cannot start; make OpenClaw smaller (#21)

## [v0.14.4]

### Other changes

- List the desktop apps in SHA256SUMS (#20)

## [v0.14.3]

### Other changes

- Keep the device's character after a USB firmware update (#19)

## [v0.14.2]

### Other changes

- Show firmware updates in Settings and use an X to remove characters (#18)

## [v0.14.1]

### Fixes

- Fix release firmware downloads after the agent-buddy rename (#17)

## [v0.14.0]

### Features and improvements

- Add guided onboarding and reliable desktop activation (#15)

- Add a firmware board layer and refactor firmware (#16)


### Other changes

- Move the character selector to the top of the live demo panel (#13)

## [v0.13.1]

### Other changes

- Recover the desktop character after a lost WebGL context (#11)

## [v0.13.0]

### Features and improvements

- Add the Agent Buddy website with a live firmware-engine demo and a GitHub Pages deploy

- Add the MIT License and a trademark policy for the Agent Buddy name and logo

- Add a Sleeping state to the live demo


### Fixes

- Fix clipped descenders in headings and make the website fit phones in portrait and landscape

- Review the website code: remove dead code, share repeated logic, and fix accessibility details


### Other changes

- Tighten the website layout, split the states into rows, and move the live demo up

- Keep the website preview server running when browsers cancel requests

- Serve the website preview on port 4790 and report a busy port

- Host the overview video on the website in place of a YouTube embed

- Set the license copyright holder to Dan Wahlin

- Use plain words in the live demo text

- Cut the website's idle CPU use and rename the states headline

- Remove the Local. Private. Yours. section from the website

- Keep only the license and trademark line in the website footer

- Make the tray icon transparent and keep Settings character cards from cutting off text

- Keep Needs attention while other tools in a Copilot question's batch finish

- Center the hero device between the buttons and the next section

- Fill the window with the hero and center the device in the space under the buttons

- Loop the Working track in base-patch character packs

- Load character packs when the server compresses them

- Keep character packs installed from a path

- Resume the agent's state after a tap or click

- Point the website at getagentbuddy.com

## [v0.12.0]

### Features and improvements

- Add companion service Stop and Restart, and stop the service with the app when no device was used

## [v0.11.0]

### Features and improvements

- Add service and desktop app versions to the Settings status card

- Improve Status card text with normal size and weight


### Fixes

- Fix Needs attention for Copilot questions and plan approvals

## [v0.10.0]

### Build and maintenance

- Rebuild desktop engine for orientation firmware sources

- Preserve networking RAM and update protocol-limit tests


### Features and improvements

- Add accelerometer-based display orientation

- Add saved web alignment trim and pipelined display DMA


### Other changes

- Start Wi-Fi before renderer allocations

## [v0.9.0]

### Features and improvements

- Add desktop sounds with a volume slider, uninstall from Settings, and a simpler tray menu

- Add native Windows support: bundled service, WSL hooks, and Windows Arm64 installer

## [v0.8.1]

### Fixes

- Fix the Linux AppImage build: remove the musl serialport binding from the bundle

## [v0.8.0]

### Features and improvements

- Add the desktop app as the single entry point: Settings window, bundled service, USB firmware install, and Wi-Fi updates approved with BOOT


### Fixes

- Fix the Claude frames metadata for the new character partition size

## [v0.7.0]

### Build and maintenance

- Run the tests on three platforms, and the packer without a rig

- Drive the harness from a real bridge, and test that on three platforms

- Build the workspaces in dependency order, not alphabetical

- Stop the tests tidying up while a host is still writing

- Remove an accidentally committed hook capture file

- Give the engine CI job's pip cache a requirements file

- Pin the desktop workflow's actions and drop its PR-branch trigger


### Documentation

- Document the desktop companion as a second screen for the device

- Give the README a three-part quick start: device, Settings, desktop

- README: say how to use only the desktop app, and open the app after xattr


### Features and improvements

- Stop the new test passing for the wrong reasons

- Ship the three Agent Companion characters, and add Claude as the third


### Fixes

- Add the Copilot and OpenClaw packs, and three fixes they exposed

- Fix character switching, mixed-scale displays, and Settings' hide


### Other changes

- Agent Companion for VS Code: any agent avatar, driven by real hooks

- Close every connection on shutdown, not just the registered subscribers

- Record Dan Wahlin's approval of the vendored code

- Lift what every host needs out of the extension

- Let each window follow its own project

- Find out whether Tauri can do click-through

- Keep the transitions a real hand produced

- Run the bridge as a process, for a shell that is not Node

- Share the page between hosts, not just the pieces under it

- Put the companion in a window of its own

- Check what Copilot CLI actually sends, rather than assuming

- Give the shim a home that outlives the host that installed it

- Let the companion be moved, and be quit

- Let the desktop app change character

- Make the window actually show the character it was told to

- Make the tray icon look like the character it is showing

- Make the icon folder, since it is no longer checked in

- Describe the thing it has become, not the thing it started as

- Apply remaining changes

- Quit without a Chromium error on the way out

- Bring the Desktop Agent Companion in under desktop/

- Make the Desktop Agent Companion at home under desktop/

- Let the companion service drive the desktop companion

- Draw the desktop character with the device's own engine

- Show the desktop character on a copy of the device

- Give the desktop device a lit rim, and a switch to hide it

- Share the per-frame character step between device, desktop and preview

- Make the desktop companion light enough to leave running

- Drop the .vsix attribute left from the VS Code extension

- Remove what the desktop no longer uses, and share the warm-up render

- Let people run the desktop app without Rust or Emscripten

- Run the desktop app on Linux, Omarchy included, with per-OS install steps

- Give the desktop character a right-click menu: Hide, Open Settings, Close

- Make a hidden desktop character always easy to bring back

- Show a device install on the desktop without making it wait

- Show the install ring only with a device connected, and raise its label

- Trim the desktop app's CPU further, and recover from Cmd-H

- Stop the desktop app from taking keyboard focus

- Keep the render task off the unmapped pack during an install

- Let agent events end a manual state override

## [v0.6.0]

### Features and improvements

- Add Wi-Fi network scan and live join status

## [v0.5.1]

### Other changes

- Ignore permission prompts from one-shot agent runs

- Recognize one-shot Grok and Hermes runs

- Recognize Hermes one-shot runs through its python relaunch

- Show the device's Wi-Fi network on the settings page

## [v0.5.0]

### Build and maintenance

- Rebuild character packs automatically when characters change


### Documentation

- Restructure the README into a step-by-step guide

- Document the 16 MiB flash ceiling and the character art pipeline

- Make the README a focused step-by-step guide


### Features and improvements

- Add Claude as a built-in character pack


### Other changes

- Ignore recoverable Copilot errors for attention

- Clear error attention when an agent finishes its turn normally

- Keep touch alive and stop the settings menu stranding the display

- Record firmware artifact paths POSIX-style

- Let device.py send modes to protocol 6 firmware

- Offer Claude in Character Lab

- Keep internal RAM free for Wi-Fi with large blink patches

## [v0.4.0]

### Documentation

- Update OpenClaw setup documentation


### Features and improvements

- Add .gitattributes to enforce LF line endings

- Add multi-agent hooks, character packs, Wi-Fi setup, settings page, and agent badges


### Fixes

- Fix CI and explain old-Python flashing failures


### Other changes

- Use sys.executable instead of hardcoded python3

- Upgrade to Node.js 24 LTS

- Center character thumbnails on the settings page

## [v0.3.1]

### Fixes

- Fix portable release validation

## [v0.3.0]

### Features and improvements

- Add sleeping state and portable daemon

- Add OpenClaw character support

## [v0.2.0]

### Build and maintenance

- Present animated demo as circular display

- Keep circular display intact across GIF frames


### Documentation

- Update README for Agent Companion rename


### Features and improvements

- Add animated character demo to README

- Document support for B and C device variants

- Add swipe-up device settings

- Add Copilot companion daemon

- Add synchronized device sound cues

- Add adjustable sound volume


### Other changes

- Refine project logo to match the thin round device

- Fit settings header to round display

- Return tapped surprise to idle

- Enlarge Working binary glyphs

- Resume working after attention

- Harden multi-agent daemon state

- Refine working and attention sounds

- Make working cue speaker audible

- Label settings controls clearly

- Clear completed subagent leases

## [v0.1.0]

### Features and improvements

- Create ESP32 Copilot firmware and sprite review studio

- Add polished character reactions and full-height working animation

- Add compact sprites, microSD support, and release automation

