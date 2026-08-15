#!/bin/bash
# Verify animation classes in served HTML + CSS, and auth redirects
html=$(curl -s http://localhost:3210/)
echo "stagger sections: $(echo "$html" | grep -c folia-stagger)"
echo "rise elements: $(echo "$html" | grep -c folia-rise)"
echo "float leaf: $(echo "$html" | grep -c folia-float)"
echo "reveal hidden wrappers: $(echo "$html" | grep -c 'opacity-0')"
echo "notes redirect code: $(curl -s -o /dev/null -w "%{http_code}" http://localhost:3210/notes)"
echo "record redirect code: $(curl -s -o /dev/null -w "%{http_code}" http://localhost:3210/record)"
css=$(echo "$html" | grep -o '/_next/static/css/[^"]*' | head -1)
echo "css path: $css"
echo "motion utilities in CSS: $(curl -s "http://localhost:3210$css" | grep -c 'folia-')"
