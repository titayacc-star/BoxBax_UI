#!/bin/bash
# BoxBax UI — Git setup & push to GitHub
# รันสคริปต์นี้ใน Terminal จาก project folder

set -e

cd "$(dirname "$0")"

echo "📁 Project: $(pwd)"

# ลบ lock file ถ้ามี
if [ -f ".git/index.lock" ]; then
  rm -f ".git/index.lock"
  echo "🔓 Removed stale index.lock"
fi

# ตั้งค่า git user (ใช้ global ถ้ามีอยู่แล้ว)
git config user.email "titayacc@gmail.com"
git config user.name "titayacc-star"
git branch -M main

# Commit ถ้ายังไม่มี commit
if git log --oneline -1 &>/dev/null; then
  echo "✅ Already has commits"
else
  git add -A
  git commit -m "Initial commit: BoxBax UI project"
  echo "✅ Committed"
fi

# เชื่อม remote
if git remote get-url origin &>/dev/null; then
  echo "ℹ️  Remote 'origin' already set: $(git remote get-url origin)"
else
  git remote add origin https://github.com/titayacc-star/BoxBax_UI.git
  echo "✅ Remote added"
fi

# Push
echo ""
echo "🚀 Pushing to GitHub..."
git push -u origin main

echo ""
echo "✅ Done! Repo is live at: https://github.com/titayacc-star/BoxBax_UI"
