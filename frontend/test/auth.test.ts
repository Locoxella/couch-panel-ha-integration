// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { authImeTarget, useNumericKeypad } from '../src/auth';

describe('Home Assistant keyboard Done', () => {
  it('moves from a shadow-root username to password, then skips the visibility toggle', () => {
    const form = document.createElement('form');
    form.innerHTML = '<ha-textfield></ha-textfield><ha-textfield></ha-textfield><ha-button variant="brand"></ha-button>';
    const [usernameHost, passwordHost, submitHost] = form.children;
    const username = document.createElement('input');
    username.autocomplete = 'username';
    const password = document.createElement('input');
    password.type = 'password';
    password.autocomplete = 'current-password';
    const toggle = document.createElement('button');
    const submit = document.createElement('button');
    submit.type = 'button';
    usernameHost.attachShadow({ mode: 'open' }).append(username);
    passwordHost.attachShadow({ mode: 'open' }).append(password, toggle);
    submitHost.attachShadow({ mode: 'open' }).append(submit);

    expect(authImeTarget(username)).toBe(password);
    expect(authImeTarget(password)).toBe(submit);
    password.disabled = true;
    expect(authImeTarget(username)).toBeUndefined();
  });
});

describe('MFA code keypad', () => {
  it('switches one-time-code inputs to the telephone keypad and leaves others alone', () => {
    const code = document.createElement('input');
    code.autocomplete = 'one-time-code';
    const username = document.createElement('input');
    username.autocomplete = 'username';

    useNumericKeypad(code);
    useNumericKeypad(username);

    expect(code.type).toBe('tel');
    expect(code.inputMode).toBe('numeric');
    expect(username.type).toBe('text');
  });
});
