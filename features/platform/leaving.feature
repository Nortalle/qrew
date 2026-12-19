Feature: Leave a session
  As a participant, I want to leave a session when I want, so that I am free
  to stop without stopping the others (G2).

  Traces: US-10, IN-11.

  @SC-29
  Scenario: A participant leaves and the others go on
    Given Ana, Ben and Chloe are participants of a session
    When Ben leaves the session
    Then Ana's and Chloe's devices show that Ben left
    And Ben is not a participant of the session
    And Ana and Chloe go on with the app

  @SC-30
  Scenario: The session ends when its last participant leaves
    Given Ana is the only participant of a session
    When Ana leaves the session
    Then Ana's device shows the shell
    And reloading Ana's page does not resume the session
