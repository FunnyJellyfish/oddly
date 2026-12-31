# Oddly, Inc.

> We looked at that and said: this can be improved.

The website of Oddly, Inc., a fictional and extremely confident technology company run by CEO Stephen Stubborn (pronounced stū-born) and CFO Stephen Stupid (no relation). Every product has its own page, most of them do something when you click on them, and every one of them is Certification: Pending.

Live at **[oddly-inc.com](https://www.oddly-inc.com)**.

## What's here

The site is plain static HTML. Each page is a single self-contained file with its own CSS and JavaScript, and there is no build step. The homepage (`index.html`) lists everything: the catalog of product sites, the software, the downloads, and the keynote film.

### Product sites

| Page | Product | Category |
|---|---|---|
| `cars.html` | Oddly Cars: Front-Front, Back-Back, Oddly Autonomous™ | Mobility |
| `roadster.html` | Oddly Roadster: eight seats, thirteen rockets | Mobility |
| `cars-app.html` | Oddly Cars App, version 1.0.4 | Mobility |
| `oddly-autonomous-2.html` | Oddly Autonomous 2.0: no steering wheel, trip planner, Armor Glass demo, configurator (photo in `media/oddly-autonomous-2.jpg`) | Mobility |
| `elevator.html` | Oddly Elevators | Facilities |
| `human.html` | Oddly Human 1: Precision Force Delivery™ | Robotics |
| `pool.html` | Oddly Pool Cleaner | Home |
| `nukemow.html` | Oddly NukeMow™ | Home |
| `acid.html` | Oddly Acid™ | Labs |
| `ahctpac.html` | ahctpac, the reverse CAPTCHA | Labs |
| `park.html` | oAction Park | Entertainment |
| `shmock.html` | Tickelish Shmock | Social |
| `plane-pressurizer.html` | Oddly Plane Pressurizer | Travel |
| `terafab.html` | Oddly Terafab, Santa Barbara, CA | Manufacturing |
| `hair-lubricator.html` | Oddly Hair Lubricator | Personal Care |
| `now.html` | Oddly NOW™ Series: NOW Toaster and NOW Kettle | Kitchen |
| `otag.html` | oTag | Accessories |
| `osiri.html` | oSiri 2.0 (beta) | AI |
| `ojacket.html` | oJacket | Apparel |
| `ophone2.html` | oPhone 2: eight cameras, oThink Pro, Neural Core (with its own launch film) | Phones |
| `ofountain.html` | oFountain: a 10,000 PSI supersonic soda fountain, with the Fire Control game | Kitchen |
| `tv-pro.html` | Oddly TV Pro: a "smart" TV with no remote; Oddly Autonomous™ picks what it shows and when, with a working TV, a predicted daily schedule and an ignored request box | Home |
| `up-down.html` | The Up-Down: a 100% reusable rocket that brings the satellite back too, with a 3D launch, refuel and booking form | Mobility |
| `ocloud.html` | oCloud: a roof laser stores your data in an actual cloud, with a live 3D cloud you can write to and download from as rain, plus a weather forecast that is the status page | Accessories |
| `journey.html` | The Journey of Oddly: essay and timeline | Corporate |
| `newsletter.html` | This Can Be Improved: the Oddly newsletter by Stephen Stubborn, for people signed in with an Oddly ID. The issues live in Supabase (`supabase/schema.sql`), not in this repo | Corporate |
| `stephen-stubborn.html` | About Stephen Stubborn: age, height, résumé, Katana AI, FAQ (linked from Leadership) | Corporate |
| `stephen-stupid.html` | About Stephen Stupid, CFO (no relation): law and finance degrees, résumé, Deferred Win Calculator, FAQ | Corporate |
| `vincenzo.html` | Vincenzo, co-inventor of the Hair Lubricator (under Stubborn's Friends on the Stephen Stubborn page) | Corporate |
| `crew.html` | Our Crew (under Leadership): the five engineer classes, the Butlermobile, the All-Day Work Setup, and the fourteen teams | Corporate |
| `hq.html` | Oddly Headquarters: 75 stories next to the Terafab, with a ride-the-elevator directory, Level 75 (Stephen Stubborn's office), First Class on 74, the Butler Charging Level and the Soixante-Douze restaurant | Corporate |

### Software

| File | What it is |
|---|---|
| `oos.html` | oOS 2.0, the oPhone 1 operating system, with the oStore, Oddly Brain, widgets and companion apps |
| `oddlyos.html` | Oddly OS, the desktop operating system |
| `vision/ovision.html` | oVision UnPro, spatial computing for a phone headset: hand tracking, passthrough, installable and offline (at oddly-inc.com/vision) |
| `war.html` | Pending Victory (formerly Iron Meridian), a real-time strategy game (also at war.oddly-inc.com) |

### Companion apps

These are phone-sized apps that open on their own or inside oOS 2.0. Adding `?oos=1` to the URL gives the embedded layout that oOS uses.

| File | Companion to |
|---|---|
| `Oddly-Cars-App-1.0.4.html` | Oddly Cars and the Roadster |
| `Oddly-Human-App.html` | Oddly Human 1 |
| `oPressure-App.html` | Plane Pressurizer |
| `NukeMow-App.html` | NukeMow™ |
| `OPC-Command-App.html` | Pool Cleaner |
| `Hive-App.html` | Hair Lubricator |
| `NOW-App.html` | NOW™ Series |
| `Oddly-Find-App.html` | oTag |

### Other files

- `index.html`: the homepage.
- `account.html`: Oddly ID, the account page (sign in, your saves, download or delete your data).
- `oddly-account.js`: the Oddly ID script that pages load to sign in and back up their saves.
- `supabase/schema.sql` and `supabase/SETUP.md`: the Oddly ID database, with the newsletter issues and Notifications, and how to switch it on.
- `404.html`: the "Page Decommissioned" page.
- `lorem.html`: Lorem Ipsum (served at lorem.oddly-inc.com).
- `book.pdf`: The Oddly Book.
- `interview.md`: the oPhone 1 launch interview.
- `media/ces-2027-teaser.mp4` and `media/ces-2027-teaser-poster.jpg`: the 1:15 CES 2027 teaser on the homepage, right above the keynote film. Close-ups of the Roadster 2, the Human 2 and the Tornado Maker, 3D rendered with an original soundtrack and Stephen Stubborn's recorded voice.
- `media/oddly-keynote.mp4` and `media/oddly-keynote-poster.jpg`: the 1:51 keynote film on the homepage. It is 3D rendered with an original soundtrack and runs from the Roadster to the oSiri 2.0 finale.
- `terafab-3d.js` and `terafab-entrance.jpg`: assets for the Terafab page.
- `favicon.svg`: the Oddly logo.
- `vercel.json`: subdomain routing (see below).

## Running it locally

There is nothing to install. Serve the folder over HTTP so that pages which load other files (the oOS companion apps, the Terafab 3D model, the film) work:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deployment

The site is hosted on [Vercel](https://vercel.com) as a static site and deploys automatically when `main` changes. `vercel.json` maps the subdomains:

| Subdomain | Serves |
|---|---|
| `lorem.oddly-inc.com` | `lorem.html` |
| `ahctpac.oddly-inc.com` | `ahctpac.html` (the path `/ahctpac.html` on the main domain redirects home) |
| `war.oddly-inc.com` | `war.html` |

## Adding a product

1. Create `<product>.html` in the house style:
   - Colors: `#080A14` background, `#7B4FFF` purple, `#2EE9A5` mint, `#F5A623` amber.
   - Fonts: Fraunces, Space Grotesk and JetBrains Mono.
   - The official logo in the header, linking to `/`.
   - A "Certification: Pending" badge, and the sign-off "This is not a bug. — Oddly, Inc."
2. Add it to the end of the `SITES` list in `index.html`, with `cat` set to one of the ids in `DIVISIONS`. The last four entries fill Most Recent automatically. If it has a companion app, also add the app to `DOWNLOADS`.
3. Add a timeline entry and a footer mention in `journey.html`.
4. If there is a companion app, register it in `oos.html` in three places: `WEB_APPS`, `STORE_CATALOG`, and the Oddly Account device map.

## Saved data

Several pages remember things in your browser's `localStorage`: oSiri's one prompt, the oPhone passcode and setup, Oddly OS users and high scores, the Roadster's paint color, and app settings. Ideas from the "Message Stephen Stubborn, Literally" form go to a Google Form (below). To start fresh, open a private window or clear the site data for oddly-inc.com.

### Oddly ID

Oddly ID is one sign-in for the whole site. When someone is signed in, `oddly-account.js` copies the saves of oVision UnPro, oOS 2.0, Oddly OS and Pending Victory to their account (a Supabase database) and brings them back on other devices. Apps keep saving to the browser as before; the script notices those saves and backs them up a few seconds later. Passwords, passcodes, screen locks, API keys and headset setup never leave the device. oOS's Oddly Account and oCloud use the real Oddly ID once it is switched on.

Until `CONFIG` in `oddly-account.js` has a Supabase project URL and key, Oddly ID is off and nothing is sent anywhere. [`supabase/SETUP.md`](supabase/SETUP.md) has the steps to switch it on.

## Message Stephen Stubborn email

The contact form on the home page sends each idea to a Google Form and takes no email address. To hear when an idea is live, people email Stephen Stubborn directly at sstubborn@oddly-inc.com, which the form shows before and after sending. Reply to them from that inbox when the idea is live.

---

© Oddly, Inc. All products are fictional. Certification: Pending.
