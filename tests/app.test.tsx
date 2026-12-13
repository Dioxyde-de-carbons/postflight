// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { simulate, toPf2 } from './flight';

class FakeResizeObserver {
  constructor(private cb: ResizeObserverCallback) {}
  observe() {
    this.cb([{ contentRect: { width: 800 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public/${url}`, 'utf8')));
});

const file = (name: string, text: string) => new File([text], name, { type: 'text/plain' });
const readout = (label: string) => screen.getAllByText(label, { selector: 'dt' })[0].nextElementSibling?.textContent;

async function loadSample() {
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: 'Load a sample flight' }));
  await screen.findByText('Flight against the sim');
}

describe('empty state', () => {
  it('says what the app reads and offers a sample', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Drop an altimeter log here to see the flight.' })).toBeVisible();
    expect(screen.getByText('Open log files')).toBeVisible();
    expect(screen.getByText(/Nothing is uploaded/)).toBeVisible();
  });
});

describe('a loaded flight', () => {
  it('shows the events, the chart and the sim comparison', async () => {
    await loadSample();
    expect(screen.getByRole('heading', { name: 'Sample flight (simulated log)' })).toBeVisible();
    expect(readout('Apogee')).toMatch(/^\d{4} ft at \d+\.\d{2} s$/);
    expect(readout('Drag in the coast')).toMatch(/^\+\d+\.\d%$/);
    const chart = screen.getByRole('img', { name: /Altitude against time from liftoff/ });
    expect(chart.querySelectorAll('path.trace')).toHaveLength(2);
    expect(chart.querySelectorAll('.event text')).toHaveLength(5);
    expect(within(screen.getByRole('list', { name: 'Loaded files' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('switches units and remembers the choice', async () => {
    await loadSample();
    await userEvent.click(screen.getByRole('radio', { name: 'm' }));
    expect(readout('Apogee')).toMatch(/ m at /);
    expect(localStorage.getItem('postflight:unit')).toBe('m');
  });

  it('plots velocity', async () => {
    await loadSample();
    await userEvent.click(screen.getByRole('radio', { name: 'Velocity' }));
    expect(screen.getByRole('img', { name: /Vertical velocity against time/ })).toBeVisible();
  });

  it('drops the comparison when the sim is hidden or removed', async () => {
    await loadSample();
    await userEvent.click(screen.getByRole('checkbox', { name: /Sample OpenRocket sim/ }));
    expect(screen.queryByText('Flight against the sim')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Sample OpenRocket sim' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Sample flight (simulated log)' }));
    expect(screen.getByText('Drop an altimeter log here to see the flight.')).toBeVisible();
  });

  it('reads values at the cursor from the keyboard and the pointer', async () => {
    await loadSample();
    const chart = screen.getByRole('img', { name: /Altitude/ });
    expect(screen.getByText(/Point at the chart/)).toBeVisible();
    const key = (key: string, shiftKey = false) => fireEvent.keyDown(chart, { key, shiftKey });
    key('ArrowRight');
    expect(screen.getByText('0.50 s')).toBeVisible();
    key('ArrowRight', true);
    expect(screen.getByText('5.50 s')).toBeVisible();
    key('ArrowLeft');
    expect(screen.getByText('5.00 s')).toBeVisible();
    key('Home');
    expect(screen.getByText('0.00 s')).toBeVisible();
    key('End');
    key('a');
    expect(chart.querySelectorAll('.cursor circle').length).toBeGreaterThan(0);
    fireEvent.blur(chart);
    expect(screen.getByText(/Point at the chart/)).toBeVisible();
    fireEvent.pointerMove(chart, { clientX: 300 });
    expect(screen.queryByText(/Point at the chart/)).toBeNull();
    fireEvent.pointerLeave(chart);
    expect(screen.getByText(/Point at the chart/)).toBeVisible();
  });
});

describe('opening files', () => {
  it('opens logs from the file picker and reports files it cannot read', async () => {
    render(<App />);
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    await userEvent.upload(input, [file('flight.pf2', toPf2(simulate())), file('notes.txt', 'hello')]);
    expect(await screen.findByRole('heading', { name: 'flight.pf2' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('notes.txt: No rows of numbers found.');
  });

  it('asks for columns when it cannot tell them, then loads the flight', async () => {
    const s = simulate();
    const text = 'a,b,c\n' + s.time.map((t, i) => `${t},${(s.altitude[i] / 0.3048).toFixed(1)},0`).join('\n');
    render(<App />);
    await userEvent.upload(document.querySelector('input[type=file]') as HTMLInputElement, file('mystery.csv', text));
    await screen.findByRole('heading', { name: 'Pick the columns in mystery.csv' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Altitude' }), 'b');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Time is in' }), 'seconds');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Altitude is in' }), 'feet');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Time' }), 'a');
    await userEvent.click(screen.getByRole('button', { name: 'Load flight' }));
    expect(await screen.findByRole('heading', { name: 'mystery.csv' })).toBeVisible();
    expect(parseFloat(readout('Apogee') ?? '') * 0.3048).toBeCloseTo(s.truth.apogee, -1);
  });

  it('lets the column picker be cancelled', async () => {
    render(<App />);
    const text = 'a,b\n' + Array.from({ length: 30 }, (_, i) => `${i},${i}`).join('\n');
    await userEvent.upload(document.querySelector('input[type=file]') as HTMLInputElement, file('x.csv', text));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Drop an altimeter log here to see the flight.')).toBeVisible();
  });

  it('opens dropped files', async () => {
    const { container } = render(<App />);
    const types = ['Files'];
    act(() => {
      window.dispatchEvent(Object.assign(new Event('dragover', { cancelable: true }), { dataTransfer: { types } }));
    });
    expect(container.firstElementChild).toHaveClass('dragging');
    act(() => {
      window.dispatchEvent(Object.assign(new Event('dragleave'), { relatedTarget: null }));
    });
    expect(container.firstElementChild).not.toHaveClass('dragging');
    act(() => {
      window.dispatchEvent(Object.assign(new Event('dragover', { cancelable: true }), { dataTransfer: { types: ['text/plain'] } }));
    });
    expect(container.firstElementChild).not.toHaveClass('dragging');
    window.dispatchEvent(Object.assign(new Event('drop', { cancelable: true }), {
      dataTransfer: { types, files: [file('dropped.pf2', toPf2(simulate()))] },
    }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'dropped.pf2' })).toBeVisible());
  });
});
