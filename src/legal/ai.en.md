# AI Assistant Terms

Version {{VERSION}}, {{DATE}}

The AI assistant is an optional feature of «Мебель 3D». It is **off** until you turn it on in the settings ("Settings → AI assistant") and enter your own key. The assistant builds a piece of furniture from a photo or sketch and a room from a photo of the room. In a room photo the AI marks the wall lines, windows and furniture (points on the picture), and the Program itself works out the sizes from these points and your measurement; for a photo of furniture the AI describes what it sees, and the Program assembles the model from its own catalogue by its own rules. Without the AI you mark the room photo by hand and it is not sent anywhere. In the Constructor the assistant carries out requests in your own words from the command line under the 3D view: the AI turns the request into actions (sizes, sections, finishes, hardware) and the Program carries them out as one step you can undo.

## 1. How it works

1. The assistant uses Anthropic PBC's Claude models through its API. You create a key with Anthropic and pay Anthropic for use yourself, at its prices. We do not charge for this and never receive your key.
2. The Program sends requests directly from your device to Anthropic. Nothing passes through our servers (we have none).
3. Before each request the Program shows what data will be sent (for example your photo or sketch scaled down to 1568 pixels on the long side, known sizes, your comment and a description of the Program's catalogue; for the command line, your text and a description of the piece without its name and parts list). Nothing is sent without your click.
4. In the command line you can turn this preview off with the "Don't ask again" box: the request is then sent when you press Enter or the send button. You can turn the preview back on in "Settings → AI assistant".
5. Without internet the assistant does not work; the rest of the Program works as usual.

## 2. Your responsibilities

1. Follow Anthropic's terms (its commercial API terms and acceptable use policy).
2. Do not send information about other people (for example photos with people, clients' names and addresses) unless you have the right to. Send photos of someone else's home only with the owners' consent.
3. Keep the key secret. If it may have leaked, revoke it in the Anthropic console. We recommend setting a monthly spending limit there.

## 3. AI answers

1. AI answers can be inaccurate or wrong. They are hints, not an engineering calculation.
2. Models made from a photo or sketch are built by the Program's own rules; check sizes and construction yourself before production.
3. The user is responsible for decisions made on AI hints.

## 4. Data

Anthropic handles the data sent under its privacy policy and API terms. We do not receive or store this data. Results (furniture and room models) are saved in your project on your device.

## 5. How to turn it off

At any time: "Settings → AI assistant → Turn the assistant off" and "Delete key". After that the Program sends nothing.
