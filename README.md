# Joi Frames

**A movie and TV image gallery for Lampa.** Browse visual references without launching playback.

[Русский README](README.ru.md) · [Install v1.1.1](https://cdn.jsdelivr.net/gh/viktorv/joi-frames@main/joi-frames.js)

## Features

- Adds a **Frames** button to film and series detail pages.
- Browses TMDB backdrops, prioritizing images without text.
- Paginated thumbnails and a true fullscreen image viewer with auto-hiding controls, without stretching.
- Remote: Left/Right to browse, Up to toggle Fit/Fill (Fill may crop), OK to toggle controls, Back to return to the selected thumbnail.
- Reuses the image metadata already provided by Lampa; requests missing images through Lampa's own TMDB integration.
- No separate API key, account, analytics, backend or video-streaming service.
- Russian, English, Ukrainian and Polish interface labels.

## Installation

1. Open Lampa → Settings → Extensions → Add plugin.
2. Enter this URL:

   `https://cdn.jsdelivr.net/gh/viktorv/joi-frames@main/joi-frames.js`

3. Restart Lampa and open a movie or series card.
4. Choose **Frames**.

The installation link serves this repository through jsDelivr. Alternatively use the original verified URL: `https://joi-frames.vercel.app/joi-frames.js`. Both currently serve the same plugin. GitHub Pages can also serve the static file if enabled.

## Compatibility and limitations

- Tested by the project owner in Lampa Uncensored.
- Source compatibility verified against the Lampa Uncensored JavaScript interfaces; automated DOM smoke tests cover gallery navigation, pagination, missing-image requests and error handling.
- Other Lampa forks, devices and older WebViews may behave differently. Reports with the app version and device are welcome.
- TMDB backdrops may include publicity artwork, not just actual film frames. Availability depends on each title's metadata.
- No changes are made to CUB collections, streaming sources or playback.

## Local development

The plugin is a standalone ES5-style JavaScript file with no build-time dependencies.

```sh
npm install
npm test
```

The test dependencies are only for running a simulated Lampa environment. The released JS file does not use them.

## Roadmap

- More authorized image sources.
- Episode-specific galleries.
- Search by original title and year where reliable identifiers are missing.
- Wider testing on Smart TV platforms.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.

Image metadata and artwork are provided by [The Movie Database](https://www.themoviedb.org/). Images remain subject to their respective rights and source terms. This repository distributes the plugin code, not film images.

Joi Frames is an independent community project, not an official Lampa or TMDB product.

## License

The plugin code and documentation are licensed under the [MIT License](LICENSE). Third-party movie images are not covered by this license.
