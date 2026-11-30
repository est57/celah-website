# Installing Celah

Celah is free for macOS, Windows, and Linux. The installers are not yet signed with a paid developer certificate, so macOS and Windows show a security warning the first time you open them. That is normal for open-source apps without a certificate. This guide shows how to get past it safely, step by step.

> **Download only from celah.org or the official GitHub releases page** (github.com/est57/celah-research-gap). Don't use installers from other sites, chat groups, or short links, because there is no way to be sure they are the same file.

## Pick the right file

| System | File | Notes |
| --- | --- | --- |
| macOS Apple Silicon (M1, M2, M3, M4, and later) | `Celah_x.y.z_aarch64.dmg` | Most Macs since late 2020 |
| macOS Intel | `Celah_x.y.z_x64.dmg` | Older Macs with an Intel processor |
| Windows 10/11 (64-bit) | `Celah_x.y.z_x64-setup.exe` | Recommended for most people |
| Windows (MSI package) | `Celah_x.y.z_x64_en-US.msi` | For installs managed by IT admins |
| Linux (any distro) | `Celah_x.y.z_amd64.AppImage` | No install, runs directly |
| Ubuntu, Debian, Linux Mint | `Celah_x.y.z_amd64.deb` | Added to the app menu |
| Fedora, RHEL, openSUSE | `Celah-x.y.z-1.x86_64.rpm` | Added to the app menu |

`x.y.z` is the version number, for example `0.1.3`. The download button on celah.org picks the right file for your computer automatically.

**Is your Mac Apple Silicon or Intel?** Click the Apple logo in the top-left corner and choose **About This Mac**. If it says **Chip: Apple M…**, choose Apple Silicon. If it says **Processor: Intel…**, choose Intel.

## macOS

1. Open the `.dmg` file you downloaded (usually in **Downloads**).
2. In the window that appears, drag the **Celah** icon onto the **Applications** folder.
3. Open the **Applications** folder and double-click **Celah**.
4. A message says Celah **can't be opened because Apple cannot check it** (or *unidentified developer*). Click **Done** or **OK**. Don't click *Move to Trash*.
5. Open **System Settings** › **Privacy & Security**.
6. Scroll to the **Security** section, where it says Celah was blocked. Click **Open Anyway**.
7. Enter your Mac password or use Touch ID, then click **Open Anyway** once more.

You only do this once. After that Celah opens like any other app.

> The **Open Anyway** button only shows for about an hour after you try to open Celah. If you don't see it, repeat step 3, then go back to Privacy & Security.

### If you see "Celah is damaged and can't be opened"

This sometimes appears on Intel Macs. The file is not damaged; macOS is flagging an app downloaded from the internet. Remove the flag in Terminal:

1. Make sure Celah is in the **Applications** folder.
2. Open **Terminal** (search for "Terminal" with Spotlight, Cmd + Space).
3. Copy the command below, paste it into Terminal, and press Enter:

```
xattr -dr com.apple.quarantine /Applications/Celah.app
```

4. Open Celah again from Applications.

## Windows

1. Open the `Celah_x.y.z_x64-setup.exe` file you downloaded.
2. If your browser warns that the file *isn't commonly downloaded*, choose **Keep** (in Edge: click **…** › **Keep** › **Show more** › **Keep anyway**).
3. A blue **Windows protected your PC** screen appears. Click **More info**.
4. Click the **Run anyway** button that appears below.
5. Follow the installer: **Next**, pick a location (keep the default), then **Install**. No administrator rights needed.
6. When it finishes, open Celah from the **Start menu** or the desktop icon.

If Windows asks to install **Microsoft Edge WebView2**, allow it. Celah needs it to show its interface, and it is usually already on Windows 10/11.

> Antivirus programs other than Windows Defender sometimes quarantine new installers they don't recognize yet. If the installer disappears after downloading, open your antivirus, restore the Celah file from quarantine, and mark it as safe.

## Linux

### AppImage (any distro)

1. Open a terminal in the folder where you downloaded the file, then make it executable:

```
chmod +x Celah_*_amd64.AppImage
```

2. Run it:

```
./Celah_*_amd64.AppImage
```

Without a terminal: right-click the file › **Properties** › **Permissions** › tick **Allow executing file as program**, then double-click it.

If you see a message about **FUSE** or **libfuse.so.2**, install it first. On Ubuntu 22.04: `sudo apt install libfuse2`. On Ubuntu 24.04 and later: `sudo apt install libfuse2t64`.

### Ubuntu, Debian, Linux Mint (.deb)

```
sudo apt install ./Celah_*_amd64.deb
```

Celah then appears in your app menu.

### Fedora, RHEL, openSUSE (.rpm)

```
sudo dnf install ./Celah-*.x86_64.rpm
```

On openSUSE: `sudo zypper install ./Celah-*.x86_64.rpm`.

## After installing

- Follow the **Workflow** screen that appears first. The full user guide is on the [Guide](/panduan/) page (in Indonesian; the app itself has an English interface under Settings › Display).
- **Updates**: open **Settings › About › Check for updates**. Celah downloads and installs new versions itself, so you won't need to repeat the security steps above.

## Uninstalling Celah

- **macOS**: drag **Celah** from Applications to the **Trash**.
- **Windows**: **Settings › Apps › Installed apps**, find **Celah**, then **Uninstall**.
- **Linux**: delete the AppImage file, or run `sudo apt remove celah` / `sudo dnf remove celah`.

Your project data is not removed. Its location is shown under **Settings › About**; back it up from **Collection & import › Export & backup** first if you want to keep it.

## Still stuck?

| Symptom | Fix |
| --- | --- |
| No **Open Anyway** button on macOS | Open Celah once more from Applications, then check Privacy & Security right away |
| macOS: "Celah is damaged" | Run the `xattr` command in the macOS section |
| Windows: no **Run anyway** button | Click **More info** first |
| Windows: installer disappears after download | Restore it from your antivirus quarantine |
| Linux: AppImage won't start | Make sure you ran `chmod +x` and FUSE is installed |
| App opens but the window is blank (Windows) | Install Microsoft Edge WebView2 from Microsoft's site |

Still not solved? Report it on [GitHub Issues](https://github.com/est57/celah-research-gap/issues). Include your operating system and the message you see.
