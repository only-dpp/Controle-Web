from .connection import tv


BUTTONS = {
    "up": "UP",
    "down": "DOWN",
    "left": "LEFT",
    "right": "RIGHT",
    "ok": "ENTER",
    "back": "BACK",
    "home": "HOME",
}


async def press_button(button: str):
    if button not in BUTTONS:
        raise ValueError("Invalid button")

    await tv.send_button(BUTTONS[button])