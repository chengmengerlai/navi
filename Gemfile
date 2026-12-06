source "https://rubygems.org"

gem "jekyll"
gem "jekyll-seo-tag"
gem "jekyll-sitemap"
gem "html-proofer"

# Jekyll resolves `timezone: Asia/Shanghai` through tzinfo on Windows (the OS
# has no IANA zoneinfo database), so a Windows checkout needs both gems; the
# Linux build on Vercel simply does not load them.
gem "tzinfo"
gem "tzinfo-data", platforms: [:mswin, :mingw, :x64_mingw, :windows]
