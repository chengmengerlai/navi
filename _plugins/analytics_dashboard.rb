# frozen_string_literal: true

# The in-site dashboard (/analytics/ and its eight translations) reads
# /api/analytics and /api/badge, which exist only as Vercel serverless
# functions. A build that sets analytics_dashboard: false (the GitHub Pages
# overlay, see _config.github.yml) must not publish those pages or list them in
# the sitemap. GA4 collection in _includes/analytics.html is unaffected.
Jekyll::Hooks.register :site, :post_read do |site|
  next unless site.config["analytics_dashboard"] == false

  site.pages.reject! { |page| page.data["active_key"] == "analytics" }
end
