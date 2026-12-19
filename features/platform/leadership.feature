Feature: Order actions and replace a silent leader
  As a participant, I want every device to apply the same actions in the same
  order, so that we all see the same app state (G2).
  As a participant, I want the session to go on when any device, the leader's
  included, leaves or goes silent, so that nobody is indispensable (G3).

  Traces: US-05, US-06, US-13, IN-06, IN-07.

  Background:
    Given Ana, Ben and Chloe joined a session in that order
    And Ana is the leader

  @SC-17
  Scenario: Every participant applies the actions in the leader's order
    When Ben and Chloe each propose an action at the same time
    Then Ana validates both actions against the app's rules and numbers them
    And every participant applies both actions in the order Ana numbered them
    And Ana, Ben and Chloe show the same app state

  @SC-18
  Scenario: An action that the app's rules refuse is applied by no participant
    When Ben proposes an action that the app's rules refuse
    Then no participant applies that action
    And Ana, Ben and Chloe show the same app state

  @SC-19
  Scenario Outline: The participant with the highest seniority replaces a leader who <event>
    When Ana <event>
    Then within 10 seconds Ben is the leader of a new epoch
    And Ben and Chloe go on with the app without any QR handshake

    Examples:
      | event         |
      | goes silent   |
      | leaves        |

  @SC-20
  Scenario: Messages from an older epoch are refused
    Given Ben became the leader of a new epoch while Ana was silent
    When Ana, back from silence, numbers an action as leader of the older epoch
    Then neither Ben nor Chloe applies that action
    And Ben and Chloe show the same app state

  @SC-21
  Scenario: A reconnection counts as joining again for seniority
    Given Ben was disconnected and then came back through a reconnection
    When Ana goes silent
    Then within 10 seconds Chloe is the leader of a new epoch
