const landerMarkers = [
  /window\.LANDER_SYSTEM\s*=\s*["']PW["']/i,
  /window\._trfd\s*=\s*window\._trfd\s*\|\|\s*\[\]/i,
  /window\._signalsDataLayer\s*=\s*window\._signalsDataLayer\s*\|\|\s*\[\]/i,
  /img1\.wsimg\.com\/signals\/js\/clients\/scc-c2\/scc-c2\.min\.js/i,
  /parking-lander\/static\/js\//i,
  /parking-lander\/static\/css\//i,
  /<div id=["']root["']><\/div>/i,
]

export const hasDomainParkingLander = html => landerMarkers.every(marker => marker.test(String(html ?? '')))

export const hasMinimalDomainParkingRedirect = html =>
  /^<!doctype html>\s*<html>\s*<head>\s*<script>\s*window\.onload\s*=\s*function\s*\(\)\s*\{\s*window\.location\.href\s*=\s*["']\/lander["']\s*\}\s*<\/script>\s*<\/head>\s*<\/html>$/i
    .test(String(html ?? '').trim())
