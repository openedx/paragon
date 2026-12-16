import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModalPopup from '../ModalPopup';

describe('<ModalPopup />', () => {
  const mockPositionRef = React.createRef();

  describe('when isOpen', () => {
    const isOpen = true;
    const closeFn = jest.fn();

    it('calls close on click events but not touchstart events', async () => {
      render(
        <ModalPopup
          positionRef={mockPositionRef}
          isOpen={isOpen}
          onClose={closeFn}
        >
          <div>Modal Contents</div>
        </ModalPopup>,
      );
      await fireEvent.touchStart(document.body);
      expect(closeFn).not.toHaveBeenCalled();
      await userEvent.click(document.body);
      expect(closeFn).toHaveBeenCalled();
    });

    it('does not call close on clicks inside the popup when rendered in a shadow root', async () => {
      const onClose = jest.fn();
      const host = document.body.appendChild(document.createElement('div'));
      const container = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
      const { unmount } = render(
        <>
          <ModalPopup positionRef={mockPositionRef} isOpen={isOpen} onClose={onClose}>
            <button type="button">Inside</button>
          </ModalPopup>
          <button type="button">Outside</button>
        </>,
        { container },
      );

      try {
        const [inside, outside] = container.querySelectorAll('button');
        await userEvent.click(inside);
        expect(onClose).not.toHaveBeenCalled();
        await userEvent.click(outside);
        expect(onClose).toHaveBeenCalledTimes(1);
      } finally {
        unmount();
        host.remove();
      }
    });
  });
});
