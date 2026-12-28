Feature: Explain handshake failures
  As a newcomer or a participant, I want each expected failure of a QR
  handshake explained with what to do next, so that someone can still join.

  Traces: US-04, IN-15, assumption AS-04, decision D-10.

  @SC-14
  Scenario Outline: An expected failure during a QR handshake is explained with a next action
    Given Ben is joining Ana's session through a QR handshake
    When <failure>
    Then <device> explains that <explanation>
    And it proposes <next action>

    Examples:
      | failure                                           | device       | explanation                                     | next action                                           |
      | Ben refuses camera access                         | Ben's device | the camera is needed to read the codes          | allowing the camera in the browser settings           |
      | Ben's device has no camera                        | Ben's device | a device without a usable camera cannot join    | joining from a device with a usable camera            |
      | Ben's in-page scanner cannot read the offer       | Ben's device | a code is in view but not read                  | moving the devices closer and holding still           |
      | Ana's camera cannot read the answer               | Ana's device | a code is in view but not read                  | moving the devices closer and holding still           |
      | Ben's browser denies access to the local network  | Ben's device | Qrew needs local network access to link devices | allowing local network access in the browser settings |
      | the link closes before Ben has joined the session | Ben's device | the link closed before Ben could join           | trying again                                          |

  @SC-15
  Scenario: A link that does not open after swapping roles is explained
    Given Ana and Ben have swapped roles after a link that did not open
    When the link between Ana and Ben does not open again
    Then Ana's and Ben's devices explain that this network may not let devices reach each other
    And they propose joining another Wi-Fi network

  @SC-16
  Scenario Outline: A participant without a usable camera cannot start a QR handshake
    Given <context>
    When Ana starts a QR handshake
    Then Ana's device explains that nobody can join through a device without a usable camera
    And it proposes <next action>

    Examples:
      | context                                                                          | next action                                                    |
      | Ana is the only participant of a session, on a device without a usable camera    | creating the session again from a device with a usable camera |
      | Ana and Ben are participants of a session, and Ana's device has no usable camera | letting the newcomer join through Ben                          |
