package web

import "embed"

// Dist is the Vite production build (npm run build in this folder).
//
//go:embed all:dist
var Dist embed.FS
