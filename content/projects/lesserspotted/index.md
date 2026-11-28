---
title: "Lesser Spotted"
date: 2025-09-10T12:00:00Z
summary: "search drone and satellite imagery by pointing at an example"
link: "https://lesserspotted.io"
tags: [maps, imagery, search]
pinned: true
weight: 20
---

Lesser Spotted is a business I co-founded to help land managers and environmental and engineering professionals spend less time searching imagery and more time applying their expertise. It is a geospatial analysis engine for drone, aerial and satellite imagery: you show it an example of a habitat, weed or feature and it finds the rest.

{{< story >}}

You upload a GeoTIFF, or start from one of the demo layers. Click a few tiles that show what you want and a few that don't, and it marks every tile in the layer that looks like your examples. The result comes back as a count and an area. Add examples where it got things wrong and run it again.

{{< figure src="fig-results-close.jpg" alt="Close view of the search results: a grid of green outlined squares over pale bare ground, stopping at the edge where grass begins" caption="The same result closer in. The matches stop where the bare ground gives way to grass, and the two solid squares are the examples I clicked." >}}

A model you are happy with can be saved and run on other layers. Results export as files, and there is an API for pulling them into other tools.

It has been in development since September 2025 and is in private beta. [The preview at lesserspotted.io](https://lesserspotted.io) is open to anyone on a laptop, with no account. Area search, shown here, works in the preview. Object search, for counting individual things such as birds, is marked there as coming soon.
