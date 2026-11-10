@echo off
title Draftline Studio - Visual Setup Server
echo Starting Visual Setup Administrator...
start "" "http://localhost:5173/#setup"
call npm run dev
