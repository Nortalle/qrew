Feature: Take part without sight
  As a newcomer or a participant who cannot see the screen, I want to join a
  session and follow it on my own, so that I take part like anyone else (G9).

  Traces: US-14, IN-19, constraint C9, decisions D-11 and D-13.

  @SC-36
  Scenario Outline: A QR handshake is guided without sight, <who> scanning
    Given <scanner> uses a screen reader, with nobody's help
    And Ben is joining Ana's session through a QR handshake
    When <scanner> aims <reader> toward <code>
    Then <scanner>'s device gives an announcement of whether <code> is in view
    And it gives an announcement when <code> is read

    Examples:
      | who             | scanner | reader                 | code       |
      | the newcomer    | Ben     | Qrew's in-page scanner | the offer  |
      | the participant | Ana     | Ana's camera           | the answer |

  @SC-37
  Scenario Outline: A message for a participant is announced, <message>
    Given Ana, Ben and Chloe are participants of a session
    And Ben uses a screen reader
    When <event>
    Then Ben's screen reader gives an announcement that <message>
    And the announcement does not move Ben's focus

    Examples:
      | event                        | message               |
      | Chloe is disconnected        | Chloe is disconnected |
      | Ben is disconnected          | Ben is disconnected   |
      | Chloe leaves the session     | Chloe left            |
