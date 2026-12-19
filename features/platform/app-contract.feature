Feature: App contract
  As an app developer, I want the platform to tell my app about participants
  and to give it only validated actions in one order, so that I add an app
  without changing the platform (G6).

  Traces: US-13, IN-13.

  @SC-35
  Scenario Outline: The app is told when a participant <event>
    Given Ana and Ben are participants of a session
    When <participant> <event>
    Then the app on every other participant's device is told that <participant> <event>

    Examples:
      | participant | event              |
      | Chloe       | joins              |
      | Ben         | leaves             |
      | Ben         | is disconnected    |
