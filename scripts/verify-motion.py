#!/usr/bin/env python3
"""Count motion-class occurrences in served HTML and compiled CSS."""
import re
import urllib.request

html = urllib.request.urlopen("http://localhost:3210/").read().decode()

for cls in ["folia-stagger", "folia-rise", "folia-float", "folia-pop", "folia-wave-bar", 'href="/sign-up"', ">Log in<"]:
    print(f"{cls}: {html.count(cls)}")

# Dev-mode Next serves CSS through link tags; find them all
css_urls = re.findall(r'href="(/_next/static/css/[^"]+)"', html)
print("css links:", css_urls)
for url in css_urls:
    css = urllib.request.urlopen(f"http://localhost:3210{url}").read().decode()
    for token in ["folia-stagger", "folia-pop", "folia-fade", "folia-float", "folia-wave-bar", "folia-rise", "--ease-out"]:
        print(f"  {url[-24:]} {token}: {css.count(token)}")
