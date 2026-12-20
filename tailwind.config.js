// Builds GN-site/tailwind.css from the classes used in GN-site/index.html.
// Netlify runs `npm run build` on every deploy (see netlify.toml), so new
// classes added to index.html are picked up automatically. To rebuild by
// hand: npm install && npm run build
module.exports = {
  content: ['./GN-site/index.html', './GN-site/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        duke: '#005A2B',
        royal: '#0B6836',
        copper: '#564207',
        persimmon: '#989EA5',
        dandelion: '#EDEDEE',
        ironweed: '#414042'
      }
    }
  }
};
