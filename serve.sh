#!/bin/bash
echo "Starting PHP development server on http://localhost:8000"
echo "Point your frontend API_BASE_URL to this address if needed."
php -S localhost:8000 -t public/ public/index.php
