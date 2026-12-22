---
title: "Quiet Updates Work When Their Boundaries Stay Visible"
description: "A look at SilentUpdate's public design for idle-aware WinGet maintenance, non-mutating previews, explicit permissions and reviewable history."
date: 2026-11-19
kind: blog
category: "Open-source tools"
tags: ["Windows", "WinGet", "automation", "open source"]
cover: "dune"
links: ["notes-in-plain-text"]
featured: true
---

"Silent" is easily confused with leaving no trace at all. For an update tool, the better goal is the reverse. Execution stays out of the user's way while reasons, scope and outcomes remain easy to inspect. SilentUpdate is a Windows tray application that runs WinGet updates one at a time, and its public documentation describes convenience kept inside explicit limits.[^1]

## Define what counts as idle

Idle time has to be a set of conditions a program can check. According to the project README, the default policy waits for 30 minutes of continuous inactivity, AC power and sufficient spare resources, without conflicting processes. Maintenance windows, weekdays and batch size are configurable, and the pause menu allows pausing for an hour or longer or until manually resumed.

Two paths are worth distinguishing. Scheduled maintenance obeys pause settings, maintenance windows and idle conditions. Choosing **Maintain Now** in the tray menu skips idle waiting, pause settings and maintenance windows, while still checking resources and conflicting processes. A manual trigger is not unconditional installation.

## Draw the flow so it can be checked

The diagram below summarizes the division of labor between automatic maintenance and a manual preview, based on the public README. It illustrates control logic rather than internal function calls.

```mermaid
flowchart TD
    A[Tray request or monitor cycle] --> B{Request type}
    B -- Check for updates --> C[Query enabled sources and apply policy]
    C --> D[List eligible and skipped packages]
    D --> E[Install nothing and leave queue unchanged]
    B -- Automatic maintenance --> F[Check pause, window, idle, power, load and conflicts]
    F --> G{Timing and safety conditions met}
    G -- No --> H[Keep queue and wait for next cycle]
    G -- Yes --> I[Run WinGet sequentially within scope and policy]
    I --> J{User returns}
    J -- No and queue remains --> I
    J -- Yes --> K[Let current installer finish and save the rest]
    I --> L{Batch complete}
    L --> M[Verify installed version and record history]
    K --> M
```

Letting an in-flight installer finish when someone returns is a practical boundary. Interrupting an installer midway through writing files risks leaving a half-configured application that is harder to repair than a postponed update. The public README states that SilentUpdate does not actively request a restart, while installer-specific behavior remains governed by its publisher.

## Let the queue explain itself through a preview

Clicking **Check for updates** in the tray window previews eligible and skipped packages. Under the documented behavior, this step installs nothing and leaves the queue unchanged. Source selection, install scope, exclusion rules and silent-install capability all shape whether an item is skipped.

Preview also makes rule precedence visible. Exclusions take priority over allowlists, and packages with unknown scope or ordinary `.exe` installers without declared silent switches are skipped by default. Only `winget` sources are enabled by default, whereas `msstore` must be enabled explicitly after accepting its agreements and is limited to packages whose updates WinGet can find. If one source query fails, results from other sources remain available with a partial-source warning, and candidates from failed sources or cross-source ambiguities are not installed as verified packages.

## Permission is the firmest boundary

By default, SilentUpdate runs with standard user rights and updates only packages confirmed as per-user installs. Updating machine-wide packages requires turning on admin mode under **Run Schedule** and confirming Windows UAC. Switching admin mode on or off, or changing sign-in startup while admin mode is active, triggers a UAC prompt, and cancelling or failing that prompt keeps the previous setting.

The README states that SilentUpdate stores no credentials and installs no persistent elevated service. Sign-in startup and elevated updates are separate settings. Keeping "launch at sign-in" separate from "modify software for all users" matters more than minimizing the number of dialogs.

## History makes automation accountable

After an update, SilentUpdate checks the installed version through ARP and, where needed, `winget list`, rather than trusting installer output alone. The history and log views support filtering by name, ID or result, with detail views and JSON export. Read-only CLI queries also support JSON and do not trigger UAC.

A good history explains why a package stayed untouched and why a batch stopped halfway. New deployments store data under `%LOCALAPPDATA%\SilentUpdate`, and uninstalling deletes local settings, history, queue and logs. Exported records can include application lists and local paths, so review them before sharing. If you want to keep such plain-text and JSON logs alongside research notes, [Notes That Keep Their Connections in Plain Text](/en/blog/notes-in-plain-text/) offers a lightweight approach.

Good automatic updating never promises that every program is always current. It promises to do a bounded job at a reasonable moment, with clear permissions, and to record why the rest was left undone.

[^1]: Source code and documentation are in [Wechsels/SilentUpdate](https://github.com/Wechsels/SilentUpdate), and release notes and checksums are on [GitHub Releases](https://github.com/Wechsels/SilentUpdate/releases). WinGet command behavior is documented by Microsoft in the [WinGet documentation](https://learn.microsoft.com/windows/package-manager/winget/). This essay summarizes public documentation and does not replace release notes for a specific version.
