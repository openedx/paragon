import React from 'react';
import {
  fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import renderer from 'react-test-renderer';
import userEvent from '@testing-library/user-event';

import Collapsible from '.';
import CollapsibleAdvanced from './CollapsibleAdvanced';

const EXAMPLE_CONTENT = 'Example content';

const collapsibleContent = (
  <>
    <Collapsible.Trigger className="trigger d-flex align-items-center">
      <h4 className="flex-grow-1">A heading</h4>

      <span className="collapsible-card-header-icon" aria-hidden>
        <Collapsible.Visible whenClosed>+</Collapsible.Visible>
        <Collapsible.Visible whenOpen>-</Collapsible.Visible>
      </span>
    </Collapsible.Trigger>

    <Collapsible.Trigger data-testid="close-only" className="close-only" closeOnly>Close</Collapsible.Trigger>
    <Collapsible.Trigger data-testid="open-only" className="open-only" openOnly>Open</Collapsible.Trigger>

    <Collapsible.Body transitionWrapper={<div />}>
      <p className="example-content">
        {EXAMPLE_CONTENT}
      </p>
    </Collapsible.Body>
  </>
);

describe('<Collapsible />', () => {
  describe('Uncontrolled Rendering', () => {
    it('renders closed by default', () => {
      const tree = renderer.create((
        <Collapsible.Advanced>
          {collapsibleContent}
        </Collapsible.Advanced>
      )).toJSON();
      expect(tree).toMatchSnapshot();
    });
    it('renders open by default', () => {
      const tree = renderer.create((
        <Collapsible.Advanced defaultOpen>
          {collapsibleContent}
        </Collapsible.Advanced>
      )).toJSON();
      expect(tree).toMatchSnapshot();
    });
  });

  describe('Controlled Rendering', () => {
    it('renders closed by default', () => {
      const tree = renderer.create((
        <Collapsible.Advanced open={false}>
          {collapsibleContent}
        </Collapsible.Advanced>
      )).toJSON();
      expect(tree).toMatchSnapshot();
    });
    it('renders open by default', () => {
      const tree = renderer.create((
        <Collapsible.Advanced>
          {collapsibleContent}
        </Collapsible.Advanced>
      )).toJSON();
      expect(tree).toMatchSnapshot();
    });
  });

  describe('Imperative Methods', () => {
    const ref = React.createRef<CollapsibleAdvanced>();
    beforeEach(() => {
      render(
        <Collapsible.Advanced ref={ref}>{collapsibleContent}</Collapsible.Advanced>,
      );
    });
    it('opens on .open()', async () => {
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
      ref.current?.open();
      await waitFor(() => {
        expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
      });
    });

    it('closes on .close()', async () => {
      ref.current?.open();
      await waitFor(() => {
        expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
      });
      ref.current?.close();
      await waitFor(() => {
        expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
      });
    });

    it('correct behavior with unmountOnExit', () => {
      let i = 0;
      function Comp() {
        i += 1;
        return <h1>Hello world</h1>;
      }
      render(
        <Collapsible.Advanced ref={ref} unmountOnExit={false}>
          <Collapsible.Body>
            <Comp />
          </Collapsible.Body>
        </Collapsible.Advanced>,
      );
      ref.current?.open();
      expect(i).toEqual(1);
      ref.current?.close();
      ref.current?.open();
      expect(i).toEqual(1);
    });
  });

  describe('Mouse Interactions', () => {
    let collapsible: CollapsibleAdvanced | null;
    const ref = React.createRef<CollapsibleAdvanced>();
    beforeEach(() => {
      render(
        <Collapsible.Advanced ref={ref}>{collapsibleContent}</Collapsible.Advanced>,
      );
      collapsible = ref.current;
    });

    it('opens on trigger click', async () => {
      expect(screen.getAllByRole('button')[0]).toBeInTheDocument();
      await userEvent.click(screen.getAllByRole('button')[0]); // Open
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });

    it('closes on trigger click', async () => {
      collapsible?.open();
      await waitFor(() => {
        expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
      });
      await userEvent.click(screen.getAllByRole('button')[0]); // Close
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('does not open on close only trigger click', async () => {
      collapsible?.close();
      await userEvent.click(screen.getByTestId('close-only')); // No-op
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('closes on close only trigger click', async () => {
      collapsible?.open();
      await userEvent.click(screen.getByTestId('close-only')); // Close
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('does not close on open only trigger click', async () => {
      collapsible?.open();
      await userEvent.click(screen.getByTestId('open-only')); // No-op
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });

    it('opens on open only trigger click', async () => {
      collapsible?.close();
      await userEvent.click(screen.getByTestId('open-only')); // Open
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });
  });

  describe('Keyboard Interactions', () => {
    let collapsible: CollapsibleAdvanced | null;
    const ref = React.createRef<CollapsibleAdvanced>();
    beforeEach(() => {
      render(
        <Collapsible.Advanced ref={ref}>{collapsibleContent}</Collapsible.Advanced>,
      );
      collapsible = ref.current;
    });

    it('opens on trigger enter keydown', async () => {
      screen.getAllByRole('button')[0].focus();
      await userEvent.keyboard('{enter}'); // Open
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });

    it('closes on trigger enter keydown', async () => {
      collapsible?.open();
      screen.getAllByRole('button')[0].focus();
      await userEvent.keyboard('{enter}'); // Close
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('does not open on close only trigger enter keydown', async () => {
      collapsible?.close();
      screen.getByTestId('close-only').focus();
      await userEvent.keyboard('{enter}'); // No-op
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('closes on close only trigger enter keydown', async () => {
      collapsible?.open();
      screen.getByTestId('close-only').focus();
      await userEvent.keyboard('{enter}'); // Close
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('does not close on open only trigger enter keydown', async () => {
      collapsible?.open();
      screen.getByTestId('open-only').focus();
      await userEvent.keyboard('{enter}'); // No-op
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });

    it('opens on open only trigger enter keydown', async () => {
      collapsible?.close();
      screen.getByTestId('open-only').focus();
      await userEvent.keyboard('{enter}'); // Open
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });

    it('opens on trigger space keyup', async () => {
      screen.getAllByRole('button')[0].focus();
      await userEvent.keyboard(' '); // Open
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });

    it('closes on trigger space keyup', async () => {
      collapsible?.open();
      screen.getAllByRole('button')[0].focus();
      await userEvent.keyboard(' '); // Close
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
    });

    it('prevents scrolling and does not toggle on space keydown', () => {
      const trigger = screen.getAllByRole('button')[0];
      trigger.focus();
      // fireEvent returns false when the handler calls preventDefault.
      expect(fireEvent.keyDown(trigger, { key: ' ' })).toBe(false);
      expect(screen.queryByText(EXAMPLE_CONTENT)).not.toBeInTheDocument();
      fireEvent.keyUp(trigger, { key: ' ' });
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
    });
  });

  describe('Default Collapsible', () => {
    it('toggles content and fires callbacks when the title is clicked', async () => {
      const onOpen = jest.fn();
      const onClose = jest.fn();
      const onToggle = jest.fn();
      render(
        <Collapsible title="Section title" onOpen={onOpen} onClose={onClose} onToggle={onToggle}>
          {EXAMPLE_CONTENT}
        </Collapsible>,
      );
      const trigger = screen.getByRole('button', { name: 'Section title' });
      expect(trigger).toHaveAttribute('aria-expanded', 'false');

      await userEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText(EXAMPLE_CONTENT)).toBeInTheDocument();
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onToggle).toHaveBeenLastCalledWith(true);

      await userEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onToggle).toHaveBeenLastCalledWith(false);
    });

    it('renders a React element title as is', () => {
      render(<Collapsible title={<h3>Heading title</h3>}>{EXAMPLE_CONTENT}</Collapsible>);
      expect(screen.getByRole('heading', { name: 'Heading title' })).toBeInTheDocument();
    });

    it('applies the styling variant class', () => {
      const { container } = render(
        <Collapsible title="Basic title" styling="basic">{EXAMPLE_CONTENT}</Collapsible>,
      );
      expect(container.firstChild).toHaveClass('pgn_collapsible', 'collapsible-basic');
    });
  });

  describe('Trigger', () => {
    it('calls the onClick, onKeyDown and onKeyUp props', async () => {
      const onClick = jest.fn();
      const onKeyDown = jest.fn();
      const onKeyUp = jest.fn();
      render(
        <Collapsible.Advanced>
          <Collapsible.Trigger onClick={onClick} onKeyDown={onKeyDown} onKeyUp={onKeyUp}>
            Toggle
          </Collapsible.Trigger>
        </Collapsible.Advanced>,
      );
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      await userEvent.click(trigger);
      expect(onClick).toHaveBeenCalledTimes(1);

      trigger.focus();
      await userEvent.keyboard('{enter}');
      expect(onKeyDown).toHaveBeenCalled();
      expect(onKeyUp).toHaveBeenCalledTimes(1);
    });

    it('does not throw when rendered outside of a Collapsible', async () => {
      render(<Collapsible.Trigger>Toggle</Collapsible.Trigger>);
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      await userEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
  });
});
