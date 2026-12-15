#!/bin/zsh
# Puts build/web on the gh-pages branch, with the earlier version under /archive/. Adds a commit; never rewrites the branch.
set -e
ROOT=${0:a:h:h}; SITE=$ROOT/build/site
[ $(stat -f %z $ROOT/build/web/index.pck) -lt 100000000 ] || { echo "index.pck is over GitHub's 100 MB limit"; exit 1; }
cd $ROOT
git fetch -q origin
[ -d $SITE ] || { git rev-parse -q --verify origin/gh-pages >/dev/null && git worktree add -q -B gh-pages $SITE origin/gh-pages || git worktree add -q --orphan -b gh-pages $SITE; }
rsync -a --delete --exclude .git $ROOT/build/web/ $SITE/
mkdir -p $SITE/archive
rsync -a $ROOT/archive/browser-version/docs/ $SITE/archive/
cp $ROOT/docs/reviews/2026-12-16-mumbai-lives/web_street.jpg $SITE/preview.jpg
touch $SITE/.nojekyll
git -C $SITE add -A
git -C $SITE commit -q -m "Publish web build from $(git rev-parse --short HEAD)"
git -C $SITE push -u origin gh-pages
