# Smart Expense Tracker

A web app to track monthly spending against a budget. Built with plain HTML, CSS and JavaScript.

## Features
- Sign up, log in and "Remember me"
- Reset a forgotten password with a recovery code
- Set and edit a monthly budget, with a warning at 80%
- Add, edit, delete and search expenses with your own categories
- Pie chart of spending by category
- Works on phones and laptops

## Run it
Open `index.html` in a browser. No install or build step.

## Files
- `index.html`: page structure
- `style.css`: design and animations
- `script.js`: login, expenses and chart logic

## Limitations
- Data is saved in the browser (localStorage), so it does not sync between devices.
- Login is for demonstration. A real app needs a server to check passwords.
- Without the recovery code, a forgotten password cannot be reset.

## Next steps
- Add a backend and database
- Reset passwords by email
