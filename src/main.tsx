import { render } from 'preact';
import '@fontsource-variable/archivo/wdth.css';
import './app/styles.css';
import { App } from './app/App';

render(<App />, document.getElementById('app')!);
