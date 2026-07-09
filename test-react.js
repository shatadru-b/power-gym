import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<div id="root"></div>');
global.window = dom.window;
global.document = dom.window.document;

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true };
  }
  componentDidCatch(error, errorInfo) {
    console.error('CAUGHT:', error.message);
  }
  render() {
    if (this.state.hasError) return 'Error';
    return this.props.children;
  }
}

function Child() {
  useEffect(() => {
    throw new Error('Test Effect Error');
  }, []);
  return 'Child';
}

const root = createRoot(document.getElementById('root'));
root.render(<ErrorBoundary><Child /></ErrorBoundary>);

setTimeout(() => console.log('Done.'), 100);
