# Publishing the portfolio

`publish-files.txt` lists the exact contents of the site. From a clean checkout,
run `python -B _qa/build-release.py _site` into a new directory. Review the
output and run `npm test` and `npm run test:python`. Playwright serves a clean
copy built by the same script. Synthetic Running QA uses a separate local
server. Public sample source and the Running update guide are linked on GitHub.

The last observed GitHub Pages deployment built the root of main. Leave that
source as-is while reviewing a PR. For an authorized release, coordinate the
Pages source change to **GitHub Actions before merging** so the old branch
publisher cannot publish the merged repository root. Confirm the custom domain
is jacknoble.org, HTTPS remains enforced, and the github-pages environment
permits main. Once the reviewed commit is on main, explicitly run **Publish
portfolio to GitHub Pages** on main. PR checks have no deploy job or Pages
permissions. Monitor the Pages deployment and verify routes, redirects,
résumé, both Lab tools, and WebAssembly content type via HTTPS.

Review outbound Git commits separately from the built artifact. Pushed source
is public regardless of deployment scope. The Actions source selection and
manual deployment require separate authorization.

[GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
