#!/bin/bash

echo "Starting InterviewHub Platform..."
echo

echo "Installing dependencies..."
npm run install-all

echo
echo "Starting the application..."
npm run dev
