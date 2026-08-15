#!/usr/bin/env python3
"""Verify the compiled production CSS contains the motion system."""
import glob

files = glob.glob(".next/**/*static*/**/*.css", recursive=True) or glob.glob(".next/**/*.css", recursive=True)
print("css files found:", [f.split("/")[-1] for f in files])

for path in files:
    css = open(path).read()
    print(f"-- {path}")
    for token in ["folia-stagger", "folia-pop", "folia-fade", "folia-float",
                  "folia-wave-bar", "folia-rise", "folia-breathe", "folia-pulse-ring"]:
        print(f"   {token}: {css.count(token)}")
    # Tailwind v4 compiles theme vars into the CSS; check the ease token got emitted
    import re
    ease = re.findall(r"--ease-out:[^;]+", css)
    print("   --ease-out value:", ease[:1])
